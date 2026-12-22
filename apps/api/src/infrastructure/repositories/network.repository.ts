import { and, asc, eq, ilike, inArray, lt, ne, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { NetworkRepository, NetworkRow } from "../../application/ports";
import type { Tx } from "../db/client";
import { guarded } from "../db/errors";
import { assets, employees, networkMacs as macs } from "../db/schema";

const pic = alias(employees, "pic");
const like = (q: string) => `%${q.replace(/[%_\\]/g, "\\$&")}%`;
const hostname = sql<string | null>`coalesce(${assets.hostname}, ${macs.hostname})`;
const unitId = sql<string>`coalesce(${assets.unitId}, ${macs.unitId})`;
const UNIQUE = { unique: "MAC ini sudah tercatat untuk perangkat yang sama" };

export const networkRepository = (tx: Tx): NetworkRepository => {
  const order = [asc(sql`lower(${hostname})`), asc(assets.assetNumber), sql`${macs.adapter} desc nulls last`, asc(macs.id)];
  const select = (where: SQL | undefined) =>
    tx
      .select({
        id: macs.id,
        assetId: macs.assetId,
        assetNumber: assets.assetNumber,
        hostname,
        picName: pic.fullName,
        unitId,
        mac: macs.mac,
        activeMac: macs.activeMac,
        isRandom: macs.isRandom,
        adapter: macs.adapter,
        lastIp: macs.lastIp,
        source: macs.source,
        note: macs.note,
        lastSeenAt: macs.lastSeenAt,
      })
      .from(macs)
      .leftJoin(assets, eq(assets.id, macs.assetId))
      .leftJoin(pic, eq(pic.id, assets.employeeId))
      .where(where)
      .orderBy(...order);

  return {
    async saveReport(asset, host, cards, by) {
      const linkable = and(
        eq(macs.unitId, asset.unitId),
        or(host ? sql`lower(${macs.hostname}) = lower(${host})` : undefined, ...cards.map((c) => eq(macs.mac, c.mac))),
        sql`not exists (select 1 from network_macs o where o.asset_id = ${asset.id} and o.mac = "network_macs"."mac")`,
      );
      if (host || cards.length) {
        await tx.update(macs).set({ assetId: asset.id, unitId: null, hostname: null, updatedAt: new Date() }).where(linkable);
      }
      if (!cards.length) return;
      await tx
        .insert(macs)
        .values(cards.map(({ ip, ...c }) => ({ ...c, assetId: asset.id, lastIp: ip, source: "pm" as const, lastSeenAt: sql`now()`, createdBy: by, updatedBy: by })))
        .onConflictDoUpdate({
          target: [macs.assetId, macs.mac],
          set: {
            activeMac: sql`excluded.active_mac`,
            isRandom: sql`excluded.is_random`,
            adapter: sql`excluded.adapter`,
            // A disconnected card has no IP: keep the last one it had.
            lastIp: sql`coalesce(excluded.last_ip, ${macs.lastIp})`,
            source: "pm",
            lastSeenAt: sql`now()`,
            updatedBy: by,
            updatedAt: sql`now()`,
          },
        });
      // Random addresses change all the time; the ones from earlier reports no longer lead to anything.
      await tx.delete(macs).where(and(eq(macs.assetId, asset.id), eq(macs.source, "pm"), eq(macs.isRandom, true), lt(macs.lastSeenAt, sql`now()`)));
    },

    async list(f) {
      // "aa:bb" and "AABB" both find AA-BB-…
      const hex = f.q && /^[0-9a-f:.\-\s]+$/i.test(f.q) ? f.q.replace(/[^0-9a-f]/gi, "").toUpperCase() : "";
      const where = and(
        f.unitId ? sql`${unitId} = ${f.unitId}` : undefined,
        f.q
          ? or(
              sql`${hostname} ilike ${like(f.q)}`,
              ilike(assets.assetNumber, like(f.q)),
              ilike(pic.fullName, like(f.q)),
              ilike(macs.lastIp, like(f.q)),
              ilike(macs.note, like(f.q)),
              ...(hex.length >= 2 ? [macs.mac, macs.activeMac].map((c) => sql`replace(${c}, '-', '') like ${like(hex)}`) : []),
            )
          : undefined,
      );
      // Sort on ids alone, then read the full rows for this page only.
      const page = tx
        .select({ id: macs.id })
        .from(macs)
        .leftJoin(assets, eq(assets.id, macs.assetId))
        .leftJoin(pic, eq(pic.id, assets.employeeId))
        .where(where)
        .orderBy(...order)
        .limit(f.pageSize)
        .offset((f.page - 1) * f.pageSize);
      const [items, [{ total }]] = await Promise.all([
        select(inArray(macs.id, page)),
        tx
          .select({ total: sql<number>`count(*)::int` })
          .from(macs)
          .leftJoin(assets, eq(assets.id, macs.assetId))
          .leftJoin(pic, eq(pic.id, assets.employeeId))
          .where(where),
      ]);
      return { items: items as NetworkRow[], total };
    },

    async get(id) {
      return ((await select(eq(macs.id, id)))[0] as NetworkRow) ?? null;
    },

    async findMac(mac, exceptId) {
      const [row] = await select(and(or(eq(macs.mac, mac), eq(macs.activeMac, mac)), exceptId ? ne(macs.id, exceptId) : undefined)).limit(1);
      return (row as NetworkRow) ?? null;
    },

    hosts: (unit) =>
      tx
        .select({ id: assets.id, assetNumber: assets.assetNumber, hostname: assets.hostname, unitId: assets.unitId })
        .from(assets)
        .where(and(unit ? eq(assets.unitId, unit) : undefined, sql`${assets.hostname} is not null`))
        .orderBy(asc(assets.hostname)),

    matchHost: (q, unit) =>
      tx
        .select({ id: assets.id, assetNumber: assets.assetNumber, hostname: assets.hostname, unitId: assets.unitId })
        .from(assets)
        .where(and(eq(assets.unitId, unit), or(sql`lower(${assets.hostname}) = lower(${q})`, sql`lower(${assets.assetNumber}) = lower(${q})`)))
        .orderBy(asc(assets.assetNumber)),

    async create(e, by) {
      const [row] = await guarded(() => tx.insert(macs).values({ ...e, createdBy: by, updatedBy: by }).returning({ id: macs.id }), UNIQUE);
      return row.id;
    },

    async update(id, patch, by) {
      await guarded(() => tx.update(macs).set({ ...patch, updatedBy: by, updatedAt: new Date() }).where(eq(macs.id, id)), UNIQUE);
    },

    async remove(id) {
      await tx.delete(macs).where(eq(macs.id, id));
    },
  };
};
