import { and, asc, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { BitlockerFilter, BitlockerRepository } from "../../application/ports";
import type { Tx } from "../db/client";
import { assets, bitlockerKeys, bitlockerKeyViews, employees, users } from "../db/schema";
import { openRecoveryKey, recoveryKeyHash, sealRecoveryKey } from "../security/recovery-key";

const pic = alias(employees, "pic");
const like = (q: string) => `%${q.replace(/[%_\\]/g, "\\$&")}%`;

const matches = (f: BitlockerFilter) =>
  and(
    f.unitId ? eq(assets.unitId, f.unitId) : undefined,
    f.q
      ? or(
          ilike(assets.assetNumber, like(f.q)),
          ilike(assets.hostname, like(f.q)),
          ilike(assets.biosSerial, like(f.q)),
          ilike(assets.serialNumber, like(f.q)),
          ilike(pic.fullName, like(f.q)),
          ilike(bitlockerKeys.keyId, like(f.q.replace(/[{}]/g, ""))),
        )
      : undefined,
  );

export const bitlockerRepository = (tx: Tx): BitlockerRepository => ({
  async save(assetId, keys, by) {
    const unique = [...new Map(keys.map((k) => [k.recoveryKey, k])).values()];
    if (!unique.length) return;
    // Old keys stay: after a rotation a drive backup may still need them. now() is the same for the whole report.
    await tx
      .insert(bitlockerKeys)
      .values(
        unique.map((k) => ({
          assetId,
          drive: k.drive,
          keyId: k.keyId,
          recoveryKey: sealRecoveryKey(assetId, k.recoveryKey),
          recoveryKeyHash: recoveryKeyHash(k.recoveryKey),
          reportedBy: by,
        })),
      )
      .onConflictDoUpdate({
        target: [bitlockerKeys.assetId, bitlockerKeys.recoveryKeyHash],
        set: { drive: sql`excluded.drive`, keyId: sql`coalesce(excluded.key_id, ${bitlockerKeys.keyId})`, reportedBy: by, lastSeenAt: sql`now()` },
      });
  },

  async known(recoveryKeys) {
    if (!recoveryKeys.length) return [];
    const byHash = new Map(recoveryKeys.map((k) => [recoveryKeyHash(k), k]));
    const rows = await tx.selectDistinct({ hash: bitlockerKeys.recoveryKeyHash }).from(bitlockerKeys).where(inArray(bitlockerKeys.recoveryKeyHash, [...byHash.keys()]));
    return rows.map((r) => byHash.get(r.hash!)!);
  },

  async list(f) {
    const where = matches(f);
    const lastView = tx
      .select({ viewedAt: bitlockerKeyViews.viewedAt, fullName: users.fullName })
      .from(bitlockerKeyViews)
      .leftJoin(users, eq(users.id, bitlockerKeyViews.userId))
      .where(eq(bitlockerKeyViews.keyId, bitlockerKeys.id))
      .orderBy(desc(bitlockerKeyViews.viewedAt))
      .limit(1)
      .as("last_view");
    const [items, [{ total }]] = await Promise.all([
      tx
        .select({
          id: bitlockerKeys.id,
          assetId: assets.id,
          assetNumber: assets.assetNumber,
          description: assets.description,
          hostname: assets.hostname,
          picName: pic.fullName,
          drive: bitlockerKeys.drive,
          keyId: bitlockerKeys.keyId,
          lastSeenAt: bitlockerKeys.lastSeenAt,
          isCurrent: sql<boolean>`${bitlockerKeys.lastSeenAt} = (select max(k.last_seen_at) from bitlocker_keys k
            where k.asset_id = "bitlocker_keys"."asset_id" and k.drive = "bitlocker_keys"."drive")`,
          lastViewedAt: lastView.viewedAt,
          lastViewedBy: lastView.fullName,
        })
        .from(bitlockerKeys)
        .innerJoin(assets, eq(assets.id, bitlockerKeys.assetId))
        .leftJoin(pic, eq(pic.id, assets.employeeId))
        .leftJoinLateral(lastView, sql`true`)
        .where(where)
        .orderBy(asc(assets.assetNumber), asc(bitlockerKeys.drive), desc(bitlockerKeys.lastSeenAt), asc(bitlockerKeys.id))
        .limit(f.pageSize)
        .offset((f.page - 1) * f.pageSize),
      tx
        .select({ total: sql<number>`count(*)::int` })
        .from(bitlockerKeys)
        .innerJoin(assets, eq(assets.id, bitlockerKeys.assetId))
        .leftJoin(pic, eq(pic.id, assets.employeeId))
        .where(where),
    ]);
    return { items, total };
  },

  async reveal(id, by) {
    const [row] = await tx
      .select({ assetId: bitlockerKeys.assetId, recoveryKey: bitlockerKeys.recoveryKey })
      .from(bitlockerKeys)
      .where(eq(bitlockerKeys.id, id));
    if (!row) return null;
    const plain = openRecoveryKey(row.assetId, row.recoveryKey);
    // Same transaction: if the record can't be written, the key isn't shown.
    await tx.insert(bitlockerKeyViews).values({ keyId: id, userId: by });
    return plain;
  },

  async views(f) {
    const where = matches(f);
    const [items, [{ total }]] = await Promise.all([
      tx
        .select({
          id: bitlockerKeyViews.id,
          assetNumber: assets.assetNumber,
          hostname: assets.hostname,
          drive: bitlockerKeys.drive,
          keyId: bitlockerKeys.keyId,
          viewedBy: users.fullName,
          viewedAt: bitlockerKeyViews.viewedAt,
        })
        .from(bitlockerKeyViews)
        .innerJoin(bitlockerKeys, eq(bitlockerKeys.id, bitlockerKeyViews.keyId))
        .innerJoin(assets, eq(assets.id, bitlockerKeys.assetId))
        .leftJoin(pic, eq(pic.id, assets.employeeId))
        .leftJoin(users, eq(users.id, bitlockerKeyViews.userId))
        .where(where)
        .orderBy(desc(bitlockerKeyViews.viewedAt), asc(bitlockerKeyViews.id))
        .limit(f.pageSize)
        .offset((f.page - 1) * f.pageSize),
      tx
        .select({ total: sql<number>`count(*)::int` })
        .from(bitlockerKeyViews)
        .innerJoin(bitlockerKeys, eq(bitlockerKeys.id, bitlockerKeyViews.keyId))
        .innerJoin(assets, eq(assets.id, bitlockerKeys.assetId))
        .leftJoin(pic, eq(pic.id, assets.employeeId))
        .where(where),
    ]);
    return { items, total };
  },
});
