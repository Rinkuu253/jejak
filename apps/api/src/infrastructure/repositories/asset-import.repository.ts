import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { AssetImportRepository } from "../../application/ports";
import { CONDITION_LABEL, STATUS_LABEL } from "../../domain/asset";
import type { Tx } from "../db/client";
import { assetEvents, assetMasterImport, assets, units, users } from "../db/schema";

const NOTE = "Data awal dari impor Excel";
const camel = (k: string) => k.replace(/_(\w)/g, (_, c: string) => c.toUpperCase());
const pic = alias(users, "pic");

export const assetImportRepository = (tx: Tx): AssetImportRepository => ({
  async existing(numbers) {
    const out = new Map<string, { id: string; unitId: string }>();
    for (let i = 0; i < numbers.length; i += 1000) {
      const rows = await tx
        .select({ n: assets.assetNumber, id: assets.id, unitId: assets.unitId })
        .from(assets)
        .where(inArray(assets.assetNumber, numbers.slice(i, i + 1000)));
      for (const r of rows) out.set(r.n, { id: r.id, unitId: r.unitId });
    }
    return out;
  },

  async stage(rows) {
    const values = rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [camel(k), v])));
    for (let i = 0; i < values.length; i += 500) {
      await tx.insert(assetMasterImport).values(values.slice(i, i + 500) as (typeof assetMasterImport.$inferInsert)[]);
    }
  },

  async run(by) {
    const [r] = (await tx.execute(sql`select * from import_asset_master(${by}::uuid)`)) as unknown as {
      inserted: number;
      updated: number;
      skipped: number;
    }[];
    return r;
  },

  async setStartingState(assetId, by, s) {
    const changes = Object.fromEntries(
      Object.entries({ location: s.location, condition: s.condition, accessories: s.accessories }).filter(([, v]) => v),
    );
    // clock_timestamp(), not now(): now() is fixed per transaction, so it would tie with the register entry.
    if (s.picUserId || s.picName) {
      // Same path as a normal handover, so the history shows who got it and where.
      await tx.execute(sql`select asset_assign(${assetId}::uuid, ${s.picUserId}::uuid, ${by}::uuid, ${s.note ?? NOTE}::text,
        ${s.unitId}::uuid, ${JSON.stringify(changes)}::jsonb, clock_timestamp(), null::text, 'not_required'::text, ${s.picName ?? null}::text)`);
      return;
    }
    if (!Object.keys(changes).length) return;
    // No PIC: record the starting location/condition as a correction of the "Aset baru" entry.
    const [reg] = await tx
      .select({ id: assetEvents.id })
      .from(assetEvents)
      .where(and(eq(assetEvents.assetId, assetId), eq(assetEvents.eventType, "register")))
      .orderBy(desc(assetEvents.createdAt))
      .limit(1);
    await tx.update(assets).set({ ...changes, updatedBy: by, updatedAt: new Date() } as Partial<typeof assets.$inferInsert>).where(eq(assets.id, assetId));
    const [a] = await tx.select({ unitId: assets.unitId }).from(assets).where(eq(assets.id, assetId));
    await tx.insert(assetEvents).values({
      assetId,
      unitId: a.unitId,
      eventType: "correction",
      occurredAt: new Date(),
      beforeState: Object.fromEntries(Object.keys(changes).map((k) => [k, null])),
      afterState: changes,
      note: s.note ?? NOTE,
      correctsId: reg?.id ?? null,
      createdBy: by,
    });
  },

  async clearParent(assetId) {
    await tx.update(assets).set({ parentAssetId: null }).where(eq(assets.id, assetId));
  },

  async exportRows(unitId) {
    const rows = await tx
      .select({ a: assets, unitCode: units.code, picLogin: pic.username, parentNumber: sql<string | null>`(select p.asset_number from assets p where p.id = ${assets.parentAssetId})` })
      .from(assets)
      .innerJoin(units, eq(units.id, assets.unitId))
      .leftJoin(pic, eq(pic.id, assets.picUserId))
      .where(unitId ? eq(assets.unitId, unitId) : undefined)
      .orderBy(asc(units.code), asc(assets.assetNumber));
    return rows.map(({ a, unitCode, picLogin, parentNumber }) => ({
      asset_number: a.assetNumber,
      unit_code: unitCode,
      asset_description: a.description,
      asset_group: a.assetGroup,
      serial_number: a.serialNumber,
      asset_criticality: a.criticality,
      area: a.area,
      owning_department: a.owningDepartment,
      parent_asset_number: parentNumber,
      wip_accounting_class: a.wipAccountingClass,
      opm_number: a.opmNumber,
      fa_asset_number: a.faAssetNumber,
      net_book_value: a.netBookValue,
      ...a.spec,
      pic: picLogin ?? a.picName,
      location: a.location,
      condition: a.condition ? CONDITION_LABEL[a.condition] : null,
      accessories: a.accessories,
      status: STATUS_LABEL[a.status],
    }));
  },
});
