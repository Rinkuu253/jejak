import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { EventRecord, EventRepository, RecordEventCommand, Upload } from "../../application/ports";
import { describeEvent, diffSnapshots, type EventType, type Snapshot } from "../../domain/asset";
import type { AttachmentKind, EventDocStatus } from "../../domain/values";
import type { Tx } from "../db/client";
import { assetEvents, assets, attachments, documents, users } from "../db/schema";

const author = alias(users, "author");

const columns = {
  id: assetEvents.id,
  assetId: assetEvents.assetId,
  type: assetEvents.eventType,
  occurredAt: assetEvents.occurredAt,
  before: assetEvents.beforeState,
  after: assetEvents.afterState,
  note: assetEvents.note,
  ticketNo: assetEvents.ticketNo,
  docStatus: assetEvents.docStatus,
  correctsId: assetEvents.correctsId,
  createdByName: author.fullName,
};

type Row = {
  id: string;
  assetId: string;
  type: string;
  occurredAt: Date;
  before: unknown;
  after: unknown;
  note: string | null;
  ticketNo: string | null;
  docStatus: EventDocStatus;
  correctsId: string | null;
  createdByName: string | null;
  assetNumber?: string;
  assetModel?: string | null;
};

const toRecord = ({ before, after, ...r }: Row): EventRecord => {
  const type = r.type as EventType;
  const { summary, meta } = describeEvent({
    type,
    before: before as Snapshot | null,
    after: after as Snapshot | null,
    note: r.note,
    ticketNo: r.ticketNo,
  });
  return { ...r, type, summary, meta };
};

const assetModel = sql<string | null>`coalesce(
  (select concat_ws(' ', lm.brand, lm.name) from laptop_models lm where lm.id = "assets"."laptop_model_id"),
  nullif(trim(concat_ws(' ', "assets"."spec"->>'manufacture', "assets"."spec"->>'machine_device_name')), ''),
  "assets"."device_info"->>'model')`;

const first = <T>(rows: unknown) => (rows as T[])[0];

export const eventRepository = (tx: Tx): EventRepository => ({
  async listForAsset(assetId) {
    const rows = await tx
      .select(columns)
      .from(assetEvents)
      .leftJoin(author, eq(author.id, assetEvents.createdBy))
      .where(eq(assetEvents.assetId, assetId))
      .orderBy(desc(assetEvents.occurredAt), desc(assetEvents.createdAt));
    return rows.map(toRecord);
  },

  async recent(unitId, limit) {
    const order = [desc(assetEvents.occurredAt), desc(assetEvents.createdAt)];
    // Pick the rows first, so the model is worked out for these few only.
    const latest = tx
      .select({ id: assetEvents.id })
      .from(assetEvents)
      .where(unitId ? eq(assetEvents.unitId, unitId) : undefined)
      .orderBy(...order)
      .limit(limit);
    const rows = await tx
      .select({ ...columns, assetNumber: assets.assetNumber, assetModel })
      .from(assetEvents)
      .innerJoin(assets, eq(assets.id, assetEvents.assetId))
      .leftJoin(author, eq(author.id, assetEvents.createdBy))
      .where(inArray(assetEvents.id, latest))
      .orderBy(...order);
    return rows.map(toRecord);
  },

  async belongsTo(eventId, assetId) {
    const rows = await tx
      .select({ id: assetEvents.id })
      .from(assetEvents)
      .where(and(eq(assetEvents.id, eventId), eq(assetEvents.assetId, assetId)));
    return rows.length > 0;
  },

  async record(cmd: RecordEventCommand) {
    const docStatus: EventDocStatus = cmd.rule ? "waiting" : "not_required";
    let eventId: string;
    let eventUnit: string;

    if (cmd.type === "handover" || cmd.type === "return") {
      // Main path for PIC changes, as the ERD asks: one SQL call writes the event and updates the asset.
      const changes = { location: cmd.next.location, condition: cmd.next.condition, accessories: cmd.next.accessories };
      const r = first<{ id: string }>(
        await tx.execute(sql`select asset_assign(
          ${cmd.asset.id}::uuid,
          ${cmd.type === "handover" ? cmd.next.employeeId : null}::uuid,
          ${cmd.userId}::uuid,
          ${cmd.note}::text,
          ${cmd.unitId ?? null}::uuid,
          ${JSON.stringify(changes)}::jsonb,
          ${cmd.occurredAt.toISOString()}::timestamptz,
          ${cmd.ticketNo}::text,
          ${docStatus}::text
        ) as id`),
      );
      eventId = r.id;
      const [e] = await tx.select({ unitId: assetEvents.unitId }).from(assetEvents).where(eq(assetEvents.id, eventId));
      eventUnit = e.unitId;
    } else {
      const { before, after } = diffSnapshots(cmd.before, cmd.next);
      if (cmd.details) after.details = cmd.details;
      const empty = (o: object) => (Object.keys(o).length ? (o as Record<string, unknown>) : null);
      const [e] = await tx
        .insert(assetEvents)
        .values({
          assetId: cmd.asset.id,
          unitId: cmd.asset.unitId,
          eventType: cmd.type,
          occurredAt: cmd.occurredAt,
          beforeState: empty(before),
          afterState: empty(after),
          note: cmd.note,
          ticketNo: cmd.ticketNo,
          correctsId: cmd.correctsId,
          docStatus,
          createdBy: cmd.userId,
        })
        .returning({ id: assetEvents.id });
      eventId = e.id;
      eventUnit = cmd.asset.unitId;
      await tx
        .update(assets)
        .set({
          status: cmd.next.status,
          employeeId: cmd.next.employeeId,
          location: cmd.next.location,
          condition: cmd.next.condition,
          accessories: cmd.next.accessories,
          updatedBy: cmd.userId,
          updatedAt: new Date(),
        })
        .where(eq(assets.id, cmd.asset.id));
    }

    let documentId: string | null = null;
    let documentNumber: string | null = null;
    if (cmd.rule) {
      const day = cmd.occurredAt.toISOString().slice(0, 10);
      documentNumber = first<{ n: string }>(
        await tx.execute(sql`select next_doc_number(${eventUnit}::uuid, ${cmd.rule.prefix}, ${day}::date) as n`),
      ).n;
      const [d] = await tx
        .insert(documents)
        .values({
          unitId: eventUnit,
          docTypeId: cmd.rule.docTypeId,
          docNumber: documentNumber,
          eventId,
          docDate: day,
          createdBy: cmd.userId,
        })
        .returning({ id: documents.id });
      documentId = d.id;
    }

    const attach = (files: Upload[], kind: AttachmentKind, withDocument: boolean) =>
      files.length
        ? tx.insert(attachments).values(
            files.map((f) => ({
              unitId: eventUnit,
              assetId: cmd.asset.id,
              eventId,
              documentId: withDocument ? documentId : null,
              kind,
              fileName: f.fileName,
              storageKey: f.storageKey,
              mimeType: f.mimeType,
              sizeBytes: f.sizeBytes,
              createdBy: cmd.userId,
            })),
          )
        : Promise.resolve();
    // signed_scan + document_id fires complete_document_on_scan, which marks the paper complete.
    await attach(cmd.files.signed, "signed_scan", true);
    await attach(cmd.files.photos, "photo", false);
    await attach(cmd.files.other, "other", false);

    return { eventId, documentNumber };
  },
});
