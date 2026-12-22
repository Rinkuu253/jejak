import { and, asc, desc, eq, getTableColumns, ilike, inArray, isNotNull, or, sql, type SQL } from "drizzle-orm";
import { alias, type PgColumn } from "drizzle-orm/pg-core";
import type { AssetFilter, AssetRecord, AssetRepository } from "../../application/ports";
import type { EventType } from "../../domain/asset";
import type { Tx } from "../db/client";
import { assets, employees, users } from "../db/schema";

const pic = alias(employees, "pic");
const creator = alias(users, "creator");
const updater = alias(users, "updater");

const model = sql<string | null>`coalesce(
  (select concat_ws(' ', lm.brand, lm.name) from laptop_models lm where lm.id = "assets"."laptop_model_id"),
  nullif(trim(concat_ws(' ', "assets"."spec"->>'manufacture', "assets"."spec"->>'machine_device_name')), ''),
  "assets"."device_info"->>'model')`;
const lastEventType = sql<EventType | null>`(select e.event_type from asset_events e where e.asset_id = "assets"."id"
  order by e.occurred_at desc, e.created_at desc limit 1)`;
const lastEventAt = sql<Date | null>`(select max(e.occurred_at) from asset_events e where e.asset_id = "assets"."id")`;

/** The parent's number, for display; the link itself is parent_asset_id. */
const parentAssetNumber = sql<string | null>`(select p.asset_number from assets p where p.id = "assets"."parent_asset_id")`;


const { legacyPicUserId: _u, legacyPicName: _n, ...assetColumns } = getTableColumns(assets);

const columns = {
  ...assetColumns,
  parentAssetNumber,
  picName: pic.fullName,
  picDepartment: pic.department,
  createdByName: creator.fullName,
  updatedByName: updater.fullName,
  model,
  lastEventType,
  lastEventAt,
};

const toRecord = (r: Record<string, any>): AssetRecord =>
  ({ ...r, lastEventAt: r.lastEventAt ? new Date(r.lastEventAt) : null }) as AssetRecord;

const like = (q: string) => `%${q.replace(/[%_\\]/g, "\\$&")}%`;

function whereFor(f: Omit<AssetFilter, "page" | "pageSize" | "status">): SQL | undefined {
  return and(
    f.unitId ? eq(assets.unitId, f.unitId) : undefined,
    f.assetGroup ? eq(assets.assetGroup, f.assetGroup) : undefined,
    f.department ? eq(pic.department, f.department) : undefined,
    f.location ? eq(assets.location, f.location) : undefined,
    f.laptopModelId ? eq(assets.laptopModelId, f.laptopModelId) : undefined,
    f.q
      ? or(
          ilike(assets.assetNumber, like(f.q)),
          ilike(assets.description, like(f.q)),
          ilike(assets.serialNumber, like(f.q)),
          ilike(assets.hostname, like(f.q)),
          ilike(pic.fullName, like(f.q)),
          sql`${model} ilike ${like(f.q)}`,
        )
      : undefined,
  );
}

export const assetRepository = (tx: Tx): AssetRepository => {
  const select = () =>
    tx
      .select(columns)
      .from(assets)
      .leftJoin(pic, eq(pic.id, assets.employeeId))
      .leftJoin(creator, eq(creator.id, assets.createdBy))
      .leftJoin(updater, eq(updater.id, assets.updatedBy));

  const one = async (where: SQL | undefined) => {
    const [row] = await select().where(where).limit(1);
    return row ? toRecord(row) : null;
  };

  return {
    async search(f) {
      const base = whereFor(f);
      const filtered = f.status ? and(base, eq(assets.status, f.status)) : base;
      const order = [desc(sql`coalesce(${lastEventAt}, "assets"."created_at")`), asc(assets.assetNumber)];
      // Sort on ids alone, then read the full columns (spec, device info, model) for this page only.
      const page = tx
        .select({ id: assets.id })
        .from(assets)
        .leftJoin(pic, eq(pic.id, assets.employeeId))
        .where(filtered)
        .orderBy(...order)
        .limit(f.pageSize)
        .offset((f.page - 1) * f.pageSize);
      const [items, byStatus] = await Promise.all([
        select().where(inArray(assets.id, page)).orderBy(...order),
        tx
          .select({ status: assets.status, n: sql<number>`count(*)::int` })
          .from(assets)
          .leftJoin(pic, eq(pic.id, assets.employeeId))
          .where(base)
          .groupBy(assets.status),
      ]);
      const counts: Record<string, number> = { all: 0 };
      for (const r of byStatus) {
        counts[r.status] = r.n;
        counts.all += r.n;
      }
      return { items: items.map(toRecord), total: (f.status ? counts[f.status] : counts.all) ?? 0, counts };
    },

    findByNumber: (n) => one(eq(assets.assetNumber, n)),

    findByNumberOrSerial: (q, unitId) =>
      one(and(or(eq(assets.assetNumber, q), eq(assets.serialNumber, q)), unitId ? eq(assets.unitId, unitId) : undefined)),

    async facets(unitId) {
      const scope = unitId ? eq(assets.unitId, unitId) : undefined;
      const distinct = async (col: PgColumn) =>
        (
          await tx
            .selectDistinct({ v: col })
            .from(assets)
            .where(and(scope, isNotNull(col)))
            .orderBy(col)
        ).map((r) => r.v as string);
      const holderDepartments = async () =>
        (
          await tx
            .selectDistinct({ v: pic.department })
            .from(assets)
            .innerJoin(pic, eq(pic.id, assets.employeeId))
            .where(and(scope, isNotNull(pic.department)))
            .orderBy(pic.department)
        ).map((r) => r.v!);
      const [groups, departments, locations] = await Promise.all([
        distinct(assets.assetGroup),
        holderDepartments(),
        distinct(assets.location),
      ]);
      return { groups, departments, locations };
    },

    async locations(unitId) {
      const rows = await tx
        .selectDistinct({ v: assets.location })
        .from(assets)
        .where(and(unitId ? eq(assets.unitId, unitId) : undefined, isNotNull(assets.location)))
        .orderBy(assets.location);
      return rows.map((r) => r.v!);
    },

    spares: (unitId) =>
      tx
        .select({ assetNumber: assets.assetNumber, hostname: assets.hostname, description: assets.description })
        .from(assets)
        .where(and(eq(assets.unitId, unitId), eq(assets.status, "available")))
        .orderBy(assets.assetNumber),

    async renumber(assetId, to) {
      // Everything links to the asset by id, so only the label changes.
      await tx.update(assets).set({ assetNumber: to, updatedAt: new Date() }).where(eq(assets.id, assetId));
    },
  };
};
