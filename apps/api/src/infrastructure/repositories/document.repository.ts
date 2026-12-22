import { and, asc, desc, eq, ilike, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { DocumentFullDetail, DocumentListItem, DocumentRepository, DocumentRule, FileRecord } from "../../application/ports";
import type { EventType } from "../../domain/asset";
import type { AssetCondition } from "../../domain/values";
import type { Tx } from "../db/client";
import { guarded } from "../db/errors";
import { assetEvents, assets, attachments, documentRules, documentSequences, documents, documentTypes, employees, units, users } from "../db/schema";

const fileColumns = { id: attachments.id, fileName: attachments.fileName, kind: attachments.kind, createdAt: attachments.createdAt };

/** A document belongs to an asset through its event, or (old paper archive, no event) through its scan. */
const assetOfDocument = sql`coalesce("asset_events"."asset_id",
  (select at.asset_id from attachments at where at.document_id = "documents"."id" and at.asset_id is not null limit 1))`;

const assetModel = sql<string | null>`coalesce(
  (select concat_ws(' ', lm.brand, lm.name) from laptop_models lm where lm.id = "assets"."laptop_model_id"),
  nullif(trim(concat_ws(' ', "assets"."spec"->>'manufacture', "assets"."spec"->>'machine_device_name')), ''),
  "assets"."device_info"->>'model')`;

const like = (q: string) => `%${q.replace(/[%_\\]/g, "\\$&")}%`;

export const documentRepository = (tx: Tx): DocumentRepository => ({
  async rules() {
    const rows = await tx
      .select({
        eventType: documentRules.eventType,
        docTypeId: documentTypes.id,
        typeKey: documentTypes.key,
        label: documentTypes.label,
        prefix: documentTypes.numberPrefix,
        required: documentRules.required,
      })
      .from(documentRules)
      .innerJoin(documentTypes, eq(documentTypes.id, documentRules.docTypeId));
    return rows.map((r) => ({ ...r, eventType: r.eventType as EventType })) as DocumentRule[];
  },

  async peekNumbers(unitId, at) {
    const year = at.getFullYear();
    const month = at.getMonth() + 1;
    const [unit] = await tx.select({ code: units.code }).from(units).where(eq(units.id, unitId));
    if (!unit) return {};
    const seqs = await tx
      .select({ prefix: documentSequences.prefix, lastNo: documentSequences.lastNo })
      .from(documentSequences)
      .where(and(eq(documentSequences.unitId, unitId), eq(documentSequences.year, year), eq(documentSequences.month, month)));
    const types = await tx.select({ prefix: documentTypes.numberPrefix }).from(documentTypes);
    const mm = String(month).padStart(2, "0");
    return Object.fromEntries(
      types.map(({ prefix }) => {
        const next = (seqs.find((s) => s.prefix === prefix)?.lastNo ?? 0) + 1;
        return [prefix, `${prefix}/${unit.code}/${year}/${mm}/${String(next).padStart(4, "0")}`];
      }),
    );
  },

  async listForAsset(assetId) {
    const docs = await tx
      .select({
        id: documents.id,
        docNumber: documents.docNumber,
        typeKey: documentTypes.key,
        typeLabel: documentTypes.label,
        status: documents.status,
        docDate: documents.docDate,
        eventId: documents.eventId,
        isLegacy: documents.isLegacy,
      })
      .from(documents)
      .innerJoin(documentTypes, eq(documentTypes.id, documents.docTypeId))
      .leftJoin(assetEvents, eq(assetEvents.id, documents.eventId))
      .where(
        and(
          // Narrows it down with indexes first; the line below has the last word.
          sql`${documents.id} in (
            select d.id from asset_events e join documents d on d.event_id = e.id where e.asset_id = ${assetId}
            union all select at.document_id from attachments at where at.asset_id = ${assetId})`,
          sql`${assetOfDocument} = ${assetId}`,
        ),
      )
      .orderBy(desc(documents.docDate), desc(documents.createdAt));

    // Only the current scan version; replaced scans stay in storage for the record.
    const scans = docs.length
      ? await tx
          .select({ ...fileColumns, documentId: attachments.documentId })
          .from(attachments)
          .where(and(inArray(attachments.documentId, docs.map((d) => d.id)), isNull(attachments.replacedBy)))
          .orderBy(asc(attachments.createdAt))
      : [];
    const files: FileRecord[] = await tx
      .select(fileColumns)
      .from(attachments)
      .where(and(eq(attachments.assetId, assetId), isNull(attachments.documentId)))
      .orderBy(desc(attachments.createdAt));

    return {
      documents: docs.map((d) => ({
        ...d,
        files: scans.filter((f) => f.documentId === d.id).map(({ documentId: _, ...f }) => f),
      })),
      files,
    };
  },

  async file(id) {
    const [row] = await tx
      .select({ storageKey: attachments.storageKey, fileName: attachments.fileName, documentId: attachments.documentId })
      .from(attachments)
      .where(eq(attachments.id, id));
    return row ?? null;
  },

  async list(f) {
    const base: SQL | undefined = and(
      f.id ? eq(documents.id, f.id) : undefined,
      f.unitId ? eq(documents.unitId, f.unitId) : undefined,
      f.typeKey ? eq(documentTypes.key, f.typeKey) : undefined,
      f.q ? or(ilike(documents.docNumber, like(f.q)), ilike(assets.assetNumber, like(f.q))) : undefined,
    );
    const where = and(base, f.status ? eq(documents.status, f.status) : undefined);
    const from = () =>
      tx
        .select({
          id: documents.id,
          docNumber: documents.docNumber,
          typeKey: documentTypes.key,
          typeLabel: documentTypes.label,
          status: documents.status,
          docDate: documents.docDate,
          createdAt: documents.createdAt,
          isLegacy: documents.isLegacy,
          assetId: assets.id,
          assetNumber: assets.assetNumber,
          forName: sql<string | null>`coalesce("asset_events"."after_state"->>'pic_name', "asset_events"."before_state"->>'pic_name')`,
          version: sql<number>`coalesce((select max(at.version) from attachments at where at.document_id = "documents"."id"), 0)::int`,
          latestFileId: sql<string | null>`(select at.id from attachments at where at.document_id = "documents"."id"
            order by at.version desc, at.created_at desc limit 1)`,
        })
        .from(documents)
        .innerJoin(documentTypes, eq(documentTypes.id, documents.docTypeId))
        .leftJoin(assetEvents, eq(assetEvents.id, documents.eventId))
        .leftJoin(assets, sql`${assets.id} = ${assetOfDocument}`);

    const [items, [{ total }], [{ waiting }]] = await Promise.all([
      from()
        .where(where)
        .orderBy(desc(documents.docDate), desc(documents.createdAt))
        .limit(f.pageSize)
        .offset((f.page - 1) * f.pageSize),
      tx
        .select({ total: sql<number>`count(*)::int` })
        .from(documents)
        .innerJoin(documentTypes, eq(documentTypes.id, documents.docTypeId))
        .leftJoin(assetEvents, eq(assetEvents.id, documents.eventId))
        .leftJoin(assets, sql`${assets.id} = ${assetOfDocument}`)
        .where(where),
      tx
        .select({ waiting: sql<number>`count(*)::int` })
        .from(documents)
        .where(and(f.unitId ? eq(documents.unitId, f.unitId) : undefined, eq(documents.status, "waiting_signature"))),
    ]);
    return { items: items as DocumentListItem[], total, waiting };
  },

  async target(id) {
    const [row] = await tx
      .select({
        id: documents.id,
        docNumber: documents.docNumber,
        status: documents.status,
        unitId: documents.unitId,
        unitCode: units.code,
        eventId: documents.eventId,
        assetId: assets.id,
        assetNumber: assets.assetNumber,
        docDate: documents.docDate,
      })
      .from(documents)
      .innerJoin(units, eq(units.id, documents.unitId))
      .leftJoin(assetEvents, eq(assetEvents.id, documents.eventId))
      .leftJoin(assets, sql`${assets.id} = ${assetOfDocument}`)
      .where(eq(documents.id, id));
    return row ?? null;
  },

  async fullDetail(id) {
    const creator = alias(users, "creator");
    const [row] = await tx
      .select({
        id: documents.id,
        docNumber: documents.docNumber,
        docDate: documents.docDate,
        status: documents.status,
        generatedKey: documents.generatedKey,
        pmScheduleId: documents.pmScheduleId,
        eventId: documents.eventId,
        isLegacy: documents.isLegacy,
        createdAt: documents.createdAt,
        completedAt: documents.completedAt,
        unitId: units.id,
        unitName: units.name,
        unitCode: units.code,
        typeId: documentTypes.id,
        typeKey: documentTypes.key,
        typeLabel: documentTypes.label,
        typePrefix: documentTypes.numberPrefix,
        needsSignature: documentTypes.needsSignature,
        creatorId: creator.id,
        creatorFullName: creator.fullName,
        creatorUsername: creator.username,
        creatorDepartment: creator.department,
        eventType: assetEvents.eventType,
        occurredAt: assetEvents.occurredAt,
        ticketNo: assetEvents.ticketNo,
        note: assetEvents.note,
        beforeState: assetEvents.beforeState,
        afterState: assetEvents.afterState,
        assetId: assets.id,
        assetNumber: assets.assetNumber,
        assetDescription: assets.description,
        serialNumber: assets.serialNumber,
        model: assetModel,
        spec: assets.spec,
        location: assets.location,
        condition: assets.condition,
        accessories: assets.accessories,
        employeeId: assets.employeeId,
      })
      .from(documents)
      .innerJoin(units, eq(units.id, documents.unitId))
      .innerJoin(documentTypes, eq(documentTypes.id, documents.docTypeId))
      .innerJoin(creator, eq(creator.id, documents.createdBy))
      .leftJoin(assetEvents, eq(assetEvents.id, documents.eventId))
      .leftJoin(assets, sql`${assets.id} = ${assetOfDocument}`)
      .where(eq(documents.id, id));

    if (!row) return null;

    let recipient: { fullName: string; department: string | null } | null = null;
    // The new holder, else (return, dispose) the one who gave it back, else today's holder. The name on paper is the one
    // recorded in the event; the employee only adds the department. Events from before the employee list have pic_user_id.
    type Holder = { employee_id?: string | null; pic_user_id?: string | null; pic_name?: string | null } | null;
    const holder =
      [row.afterState as Holder, row.beforeState as Holder].find((h) => h?.employee_id || h?.pic_user_id || h?.pic_name) ??
      { employee_id: row.employeeId };
    const known = holder.employee_id ? eq(employees.id, holder.employee_id) : holder.pic_user_id ? eq(employees.userId, holder.pic_user_id) : null;
    if (known) {
      const [e] = await tx.select({ fullName: employees.fullName, department: employees.department }).from(employees).where(known);
      if (e) recipient = { ...e, fullName: holder.pic_name ?? e.fullName };
    }
    if (!recipient && holder.pic_name) recipient = { fullName: holder.pic_name, department: null };

    return {
      id: row.id,
      docNumber: row.docNumber,
      docDate: row.docDate,
      status: row.status,
      generatedKey: row.generatedKey,
      pmScheduleId: row.pmScheduleId,
      eventId: row.eventId,
      isLegacy: row.isLegacy,
      createdAt: row.createdAt,
      completedAt: row.completedAt,
      unit: { id: row.unitId, name: row.unitName, code: row.unitCode },
      type: { id: row.typeId, key: row.typeKey, label: row.typeLabel, prefix: row.typePrefix, needsSignature: row.needsSignature },
      creator: { id: row.creatorId, fullName: row.creatorFullName, username: row.creatorUsername, department: row.creatorDepartment },
      event: row.eventId
        ? {
            id: row.eventId,
            eventType: row.eventType as EventType,
            occurredAt: row.occurredAt!,
            ticketNo: row.ticketNo,
            note: row.note,
            beforeState: row.beforeState as Record<string, unknown> | null,
            afterState: row.afterState as Record<string, unknown> | null,
          }
        : null,
      asset: row.assetId
        ? {
            id: row.assetId,
            assetNumber: row.assetNumber!,
            description: row.assetDescription,
            serialNumber: row.serialNumber,
            model: row.model,
            spec: row.spec ?? {},
            location: (row.afterState as any)?.location ?? row.location,
            condition: ((row.afterState as any)?.condition ?? row.condition) as AssetCondition | null,
            accessories: (row.afterState as any)?.accessories ?? row.accessories,
            picName: recipient?.fullName ?? null,
            picDepartment: recipient?.department ?? null,
          }
        : null,
      recipient,
    };
  },

  async setGeneratedKey(id, key) {
    await tx.update(documents).set({ generatedKey: key }).where(eq(documents.id, id));
  },

  async findByPmScheduleId(pmScheduleId) {
    const [row] = await tx
      .select({ id: documents.id, docNumber: documents.docNumber, docDate: documents.docDate })
      .from(documents)
      .where(eq(documents.pmScheduleId, pmScheduleId))
      .orderBy(desc(documents.createdAt))
      .limit(1);
    return row ?? null;
  },

  async addScans(doc, files, by) {
    const [{ v }] = await tx
      .select({ v: sql<number>`coalesce(max(${attachments.version}), 0)::int` })
      .from(attachments)
      .where(eq(attachments.documentId, doc.id));
    const version = v + 1;
    const rows = await tx
      .insert(attachments)
      .values(
        files.map((f) => ({
          unitId: doc.unitId,
          assetId: doc.assetId,
          eventId: doc.eventId,
          documentId: doc.id,
          kind: "signed_scan" as const,
          version,
          fileName: f.fileName,
          storageKey: f.storageKey,
          mimeType: f.mimeType,
          sizeBytes: f.sizeBytes,
          createdBy: by,
        })),
      )
      .returning({ id: attachments.id });
    // complete_document_on_scan (trigger) has now marked the document and its event complete.
    if (v > 0) {
      await tx
        .update(attachments)
        .set({ replacedBy: rows[0].id })
        .where(and(eq(attachments.documentId, doc.id), sql`${attachments.version} < ${version}`, isNull(attachments.replacedBy)));
    }
    return version;
  },

  async types() {
    return tx
      .select({ id: documentTypes.id, key: documentTypes.key, label: documentTypes.label, prefix: documentTypes.numberPrefix })
      .from(documentTypes)
      .orderBy(asc(documentTypes.label));
  },

  async setRuleRequired(eventType, required) {
    const rows = await tx.update(documentRules).set({ required }).where(eq(documentRules.eventType, eventType)).returning({ id: documentRules.id });
    return rows.length > 0;
  },

  async createLegacy(d) {
    // ARSIP/BAST/ACM-IT8024-NBK001/2024-03-20, with -2, -3 … if the same paper is uploaded twice.
    const base = `ARSIP/${d.prefix}/${d.assetNumber}/${d.docDate}`;
    const taken = await tx
      .select({ n: documents.docNumber })
      .from(documents)
      .where(or(eq(documents.docNumber, base), ilike(documents.docNumber, `${base.replace(/[%_\\]/g, "\\$&")}-%`)));
    const docNumber = taken.length ? `${base}-${taken.length + 1}` : base;
    const [doc] = await guarded(
      () =>
        tx
          .insert(documents)
          .values({
            unitId: d.unitId,
            docTypeId: d.docTypeId,
            docNumber,
            status: "complete",
            isLegacy: true,
            docDate: d.docDate,
            createdBy: d.by,
            completedAt: new Date(),
          })
          .returning({ id: documents.id }),
      { unique: `Nomor ${docNumber} sudah dipakai` },
    );
    await tx.insert(attachments).values({
      unitId: d.unitId,
      assetId: d.assetId,
      documentId: doc.id,
      kind: "signed_scan",
      fileName: d.upload.fileName,
      storageKey: d.upload.storageKey,
      mimeType: d.upload.mimeType,
      sizeBytes: d.upload.sizeBytes,
      createdBy: d.by,
    });
    return docNumber;
  },
});
