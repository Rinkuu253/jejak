import { asc, eq, sql } from "drizzle-orm";
import type { UnitDetail, UnitRepository } from "../../application/ports";
import type { Tx } from "../db/client";
import { guarded } from "../db/errors";
import { units } from "../db/schema";

const detailColumns = {
  id: units.id,
  code: units.code,
  name: units.name,
  note: units.note,
  isActive: units.isActive,
  createdAt: units.createdAt,
  userCount: sql<number>`(select count(*)::int from users u where u.unit_id = "units"."id")`,
  assetCount: sql<number>`(select count(*)::int from assets a where a.unit_id = "units"."id")`,
};

export const unitRepository = (tx: Tx): UnitRepository => ({
  list: (onlyId) =>
    tx
      .select({ id: units.id, code: units.code, name: units.name })
      .from(units)
      .where(onlyId ? eq(units.id, onlyId) : eq(units.isActive, true))
      .orderBy(asc(units.name)),

  async get(id) {
    const [row] = await tx.select(detailColumns).from(units).where(eq(units.id, id));
    return (row as UnitDetail) ?? null;
  },

  details: (onlyId) =>
    tx
      .select(detailColumns)
      .from(units)
      .where(onlyId ? eq(units.id, onlyId) : undefined)
      .orderBy(asc(units.name)) as Promise<UnitDetail[]>,

  async create(u) {
    const [row] = await guarded(() => tx.insert(units).values(u).returning({ id: units.id }), {
      unique: `Kode unit ${u.code} sudah dipakai`,
    });
    return row.id;
  },

  async update(id, u) {
    await guarded(() => tx.update(units).set({ ...u, updatedAt: new Date() }).where(eq(units.id, id)), {
      unique: `Kode unit ${u.code} sudah dipakai`,
    });
  },

  async remove(id) {
    await guarded(() => tx.delete(units).where(eq(units.id, id)), {
      reference: "Unit masih dipakai oleh data lain. Nonaktifkan saja unitnya.",
    });
  },
});
