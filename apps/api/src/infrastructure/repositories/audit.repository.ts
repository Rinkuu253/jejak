import { and, asc, desc, eq, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { AuditCounts, AuditDetail, AuditItemRecord, AuditRepository, AuditResult, AuditSummary } from "../../application/ports";
import type { Tx } from "../db/client";
import { assets, auditItems, audits, users } from "../db/schema";

const scanner = alias(users, "scanner");
/** Same expression as the asset list (asset.repository): the model is not a column. */
const model = sql<string | null>`coalesce(
  (select concat_ws(' ', lm.brand, lm.name) from laptop_models lm where lm.id = "assets"."laptop_model_id"),
  nullif(trim(concat_ws(' ', "assets"."spec"->>'manufacture', "assets"."spec"->>'machine_device_name')), ''),
  "assets"."device_info"->>'model')`;

const counted = (col: typeof auditItems.result) => ({
  total: sql<number>`count(*)::int`,
  found: sql<number>`(count(*) filter (where ${col} = 'found'))::int`,
  wrongLocation: sql<number>`(count(*) filter (where ${col} = 'wrong_location'))::int`,
  missing: sql<number>`(count(*) filter (where ${col} = 'missing'))::int`,
  pending: sql<number>`(count(*) filter (where ${col} = 'pending'))::int`,
});

const toCounts = (r: { total: number; found: number; wrongLocation: number; missing: number; pending: number }): AuditCounts => ({
  total: Number(r.total),
  found: Number(r.found),
  wrongLocation: Number(r.wrongLocation),
  missing: Number(r.missing),
  pending: Number(r.pending),
});

export const auditRepository = (tx: Tx): AuditRepository => ({
  async list(unitId) {
    const [heads, grouped] = await Promise.all([
      tx
        .select({
          id: audits.id,
          title: audits.title,
          location: audits.location,
          startedAt: audits.startedAt,
          finishedAt: audits.finishedAt,
          createdByName: users.fullName,
        })
        .from(audits)
        .leftJoin(users, eq(users.id, audits.createdBy))
        .where(unitId ? eq(audits.unitId, unitId) : undefined)
        .orderBy(desc(audits.startedAt)),
      tx
        .select({ auditId: auditItems.auditId, ...counted(auditItems.result) })
        .from(auditItems)
        .groupBy(auditItems.auditId),
    ]);
    const byAudit = new Map(grouped.map((g) => [g.auditId, toCounts(g)]));
    const empty: AuditCounts = { total: 0, found: 0, wrongLocation: 0, missing: 0, pending: 0 };
    return heads.map((h): AuditSummary => ({ ...h, counts: byAudit.get(h.id) ?? empty }));
  },

  async detail(id): Promise<AuditDetail | null> {
    const [head] = await tx
      .select({
        id: audits.id,
        title: audits.title,
        location: audits.location,
        startedAt: audits.startedAt,
        finishedAt: audits.finishedAt,
        createdByName: users.fullName,
      })
      .from(audits)
      .leftJoin(users, eq(users.id, audits.createdBy))
      .where(eq(audits.id, id));
    if (!head) return null;

    const rows = await tx
      .select({
        id: auditItems.id,
        assetId: auditItems.assetId,
        assetNumber: assets.assetNumber,
        description: assets.description,
        model,
        picName: sql<string | null>`coalesce(${users.fullName}, ${assets.picName})`,
        assetLocation: assets.location,
        result: auditItems.result,
        scannedAt: auditItems.scannedAt,
        scannedByName: scanner.fullName,
        note: auditItems.note,
        followedUp: sql<boolean>`(${auditItems.result} in ('wrong_location', 'missing') and exists (
          select 1 from asset_events e
          where e.asset_id = ${auditItems.assetId} and e.created_at > ${auditItems.scannedAt}
            and e.event_type not in ('register', 'maintenance')))`,
      })
      .from(auditItems)
      .innerJoin(assets, eq(assets.id, auditItems.assetId))
      .leftJoin(users, eq(users.id, assets.picUserId))
      .leftJoin(scanner, eq(scanner.id, auditItems.scannedBy))
      .where(eq(auditItems.auditId, id))
      .orderBy(asc(assets.assetNumber));

    const items: AuditItemRecord[] = rows.map((r) => ({
      id: r.id,
      assetId: r.assetId,
      assetNumber: r.assetNumber,
      description: r.description,
      model: r.model,
      picName: r.picName,
      assetLocation: r.assetLocation,
      result: r.result as AuditResult,
      scannedAt: r.scannedAt,
      scannedByName: r.scannedByName,
      note: r.note,
      followedUp: r.followedUp,
    }));
    const counts = { total: items.length, found: 0, wrongLocation: 0, missing: 0, pending: 0 };
    for (const i of items) {
      if (i.result === "found") counts.found++;
      else if (i.result === "wrong_location") counts.wrongLocation++;
      else if (i.result === "missing") counts.missing++;
      else counts.pending++;
    }
    return { ...head, counts, items };
  },

  async candidates(unitId) {
    return tx
      .select({
        id: assets.id,
        assetNumber: assets.assetNumber,
        description: assets.description,
        model,
        assetGroup: assets.assetGroup,
        location: assets.location,
        picName: sql<string | null>`coalesce(${users.fullName}, ${assets.picName})`,
        picDepartment: users.department,
      })
      .from(assets)
      .leftJoin(users, eq(users.id, assets.picUserId))
      .where(and(eq(assets.unitId, unitId), ne(assets.status, "disposed")))
      .orderBy(asc(assets.assetNumber));
  },

  async create(unitId, input, by) {
    const [row] = await tx
      .insert(audits)
      .values({ unitId, title: input.title, location: input.location, createdBy: by })
      .returning({ id: audits.id });
    // null = every asset; otherwise only the picked ones (still limited to this unit and not disposed).
    const picked = input.assetIds
      ? sql`and a.id in (${sql.join(input.assetIds.map((id) => sql`${id}::uuid`), sql`, `)})`
      : sql``;
    const added = (await tx.execute(sql`
      insert into audit_items (audit_id, unit_id, asset_id, result)
      select ${row.id}::uuid, a.unit_id, a.id, 'pending' from assets a
      where a.unit_id = ${unitId}::uuid and a.status <> 'disposed' ${picked}
      on conflict (audit_id, asset_id) do nothing
      returning asset_id`)) as unknown as unknown[];
    return { id: row.id, count: added.length };
  },

  async mark(auditId, assetNumber, result, note, by) {
    const [audit] = await tx.select({ unitId: audits.unitId }).from(audits).where(eq(audits.id, auditId));
    const [asset] = await tx.select({ id: assets.id, assetNumber: assets.assetNumber, unitId: assets.unitId }).from(assets).where(eq(assets.assetNumber, assetNumber));
    if (!audit || !asset) return null;
    if (asset.unitId !== audit.unitId) return null;

    const [existing] = await tx
      .select({ id: auditItems.id })
      .from(auditItems)
      .where(and(eq(auditItems.auditId, auditId), eq(auditItems.assetId, asset.id)));
    await tx
      .insert(auditItems)
      .values({ auditId, unitId: audit.unitId, assetId: asset.id, result, scannedAt: new Date(), scannedBy: by, note })
      .onConflictDoUpdate({
        target: [auditItems.auditId, auditItems.assetId],
        set: { result, scannedAt: new Date(), scannedBy: by, note },
      });
    return { inAudit: !!existing, assetNumber: asset.assetNumber };
  },

  async setFinished(id, finished) {
    await tx.update(audits).set({ finishedAt: finished ? new Date() : null }).where(eq(audits.id, id));
  },
});
