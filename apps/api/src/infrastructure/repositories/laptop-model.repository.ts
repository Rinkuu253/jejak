import { and, asc, eq, sql, type SQL } from "drizzle-orm";
import type { LaptopModelRepository } from "../../application/ports";
import type { Tx } from "../db/client";
import { guarded } from "../db/errors";
import { assets, laptopModelAliases as aliases, laptopModels as models } from "../db/schema";

const like = (q: string) => `%${q.replace(/[%_\\]/g, "\\$&")}%`;
const countOf = (condition: SQL) => sql<number>`(count(${assets.id}) filter (where ${condition}))::int`;

export const laptopModelRepository = (tx: Tx): LaptopModelRepository => {
  // Joined under RLS, so a session limited to one unit counts its own laptops only.
  const select = (where: SQL | undefined, unitId?: string) =>
    tx
      .select({
        id: models.id,
        brand: models.brand,
        name: models.name,
        note: models.note,
        total: countOf(sql`${assets.status} not in ('lost', 'disposed')`),
        inUse: countOf(sql`${assets.status} = 'in_use'`),
        available: countOf(sql`${assets.status} = 'available'`),
        repair: countOf(sql`${assets.status} = 'repair'`),
        gone: countOf(sql`${assets.status} in ('lost', 'disposed')`),
      })
      .from(models)
      .leftJoin(assets, and(eq(assets.laptopModelId, models.id), unitId ? eq(assets.unitId, unitId) : undefined))
      .where(where)
      .groupBy(models.id)
      .orderBy(asc(sql`lower(${models.brand})`), asc(sql`lower(${models.name})`));

  const addAlias = (modelId: string, brand: string, name: string) =>
    tx.insert(aliases).values({ modelId, key: sql`laptop_model_key(${brand}, ${name})` }).onConflictDoNothing({ target: aliases.key });

  return {
    list: (f) => select(f.q ? sql`concat_ws(' ', ${models.brand}, ${models.name}, ${models.note}) ilike ${like(f.q)}` : undefined, f.unitId),

    async get(id) {
      return (await select(eq(models.id, id)))[0] ?? null;
    },

    async findByName(brand, name) {
      const [row] = await tx
        .select({ id: models.id, brand: models.brand, name: models.name })
        .from(aliases)
        .innerJoin(models, eq(models.id, aliases.modelId))
        .where(eq(aliases.key, sql`laptop_model_key(${brand}, ${name})`));
      return row ?? null;
    },

    async create(m) {
      const [row] = await guarded(() => tx.insert(models).values(m).returning({ id: models.id }), { unique: "Tipe ini sudah ada" });
      await addAlias(row.id, m.brand, m.name);
      return row.id;
    },

    async update(id, m) {
      await guarded(() => tx.update(models).set({ ...m, updatedAt: new Date() }).where(eq(models.id, id)), { unique: "Tipe ini sudah ada" });
      await addAlias(id, m.brand, m.name);
    },

    async merge(id, intoId) {
      await tx.update(assets).set({ laptopModelId: intoId }).where(eq(assets.laptopModelId, id));
      await tx.update(aliases).set({ modelId: intoId }).where(eq(aliases.modelId, id));
      await tx.delete(models).where(eq(models.id, id));
    },

    async remove(id) {
      await guarded(() => tx.delete(models).where(eq(models.id, id)), { reference: "Tipe ini masih dipakai aset. Gabungkan ke tipe lain kalau dobel." });
    },
  };
};
