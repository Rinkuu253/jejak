import { and, asc, desc, eq, ilike, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { BitlockerRepository } from "../../application/ports";
import type { Tx } from "../db/client";
import { assets, bitlockerKeys, users } from "../db/schema";

const pic = alias(users, "pic");
const holderName = sql<string | null>`coalesce(${pic.fullName}, ${assets.picName})`;
const like = (q: string) => `%${q.replace(/[%_\\]/g, "\\$&")}%`;

export const bitlockerRepository = (tx: Tx): BitlockerRepository => ({
  async save(assetId, keys, by) {
    if (!keys.length) return;
    // Old keys stay: after a rotation a drive backup may still need them. now() is the same for the whole report.
    await tx
      .insert(bitlockerKeys)
      .values([...new Map(keys.map((k) => [k.recoveryKey, k])).values()].map((k) => ({ assetId, ...k, reportedBy: by })))
      .onConflictDoUpdate({
        target: [bitlockerKeys.assetId, bitlockerKeys.recoveryKey],
        set: { drive: sql`excluded.drive`, keyId: sql`coalesce(excluded.key_id, ${bitlockerKeys.keyId})`, reportedBy: by, lastSeenAt: sql`now()` },
      });
  },

  async list(f) {
    const where = and(
      f.unitId ? eq(assets.unitId, f.unitId) : undefined,
      f.q
        ? or(
            ilike(assets.assetNumber, like(f.q)),
            ilike(assets.hostname, like(f.q)),
            ilike(assets.biosSerial, like(f.q)),
            ilike(assets.serialNumber, like(f.q)),
            sql`${holderName} ilike ${like(f.q)}`,
            ilike(bitlockerKeys.keyId, like(f.q.replace(/[{}]/g, ""))),
          )
        : undefined,
    );
    const [items, [{ total }]] = await Promise.all([
      tx
        .select({
          id: bitlockerKeys.id,
          assetId: assets.id,
          assetNumber: assets.assetNumber,
          description: assets.description,
          hostname: assets.hostname,
          picName: holderName,
          drive: bitlockerKeys.drive,
          keyId: bitlockerKeys.keyId,
          lastSeenAt: bitlockerKeys.lastSeenAt,
          isCurrent: sql<boolean>`${bitlockerKeys.lastSeenAt} = (select max(k.last_seen_at) from bitlocker_keys k
            where k.asset_id = "bitlocker_keys"."asset_id" and k.drive = "bitlocker_keys"."drive")`,
        })
        .from(bitlockerKeys)
        .innerJoin(assets, eq(assets.id, bitlockerKeys.assetId))
        .leftJoin(pic, eq(pic.id, assets.picUserId))
        .where(where)
        .orderBy(asc(assets.assetNumber), asc(bitlockerKeys.drive), desc(bitlockerKeys.lastSeenAt), asc(bitlockerKeys.id))
        .limit(f.pageSize)
        .offset((f.page - 1) * f.pageSize),
      tx
        .select({ total: sql<number>`count(*)::int` })
        .from(bitlockerKeys)
        .innerJoin(assets, eq(assets.id, bitlockerKeys.assetId))
        .leftJoin(pic, eq(pic.id, assets.picUserId))
        .where(where),
    ]);
    return { items, total };
  },

  async reveal(id) {
    const [row] = await tx.select({ recoveryKey: bitlockerKeys.recoveryKey }).from(bitlockerKeys).where(eq(bitlockerKeys.id, id));
    return row?.recoveryKey ?? null;
  },
});
