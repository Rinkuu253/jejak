import { and, asc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import type { ManagedUser, UserFilter, UserRepository } from "../../application/ports";
import type { Tx } from "../db/client";
import { guarded } from "../db/errors";
import { roles, units, users } from "../db/schema";

const columns = {
  id: users.id,
  username: users.username,
  email: users.email,
  fullName: users.fullName,
  department: users.department,
  isActive: users.isActive,
  /** When the last sign-in block on this account ends, from any address. */
  lockedUntil: sql<Date | null>`login_locked_until(${users.id})`.mapWith((v) => new Date(v)),
  roleId: users.roleId,
  roleName: roles.name,
  roleAllUnits: roles.allUnits,
  unitId: users.unitId,
  unitName: units.name,
  lastLoginAt: users.lastLoginAt,
  createdAt: users.createdAt,
};

const like = (q: string) => `%${q.replace(/[%_\\]/g, "\\$&")}%`;

function whereFor(f: Omit<UserFilter, "page" | "pageSize">): SQL | undefined {
  return and(
    f.q ? or(ilike(users.fullName, like(f.q)), ilike(users.username, like(f.q)), ilike(users.email, like(f.q))) : undefined,
    f.roleId ? eq(users.roleId, f.roleId) : undefined,
    f.unitId ? eq(users.unitId, f.unitId) : undefined,
    f.status ? eq(users.isActive, f.status === "active") : undefined,
  );
}

const unique = { unique: "Username atau email sudah dipakai pengguna lain" };

export const userRepository = (tx: Tx): UserRepository => {
  const base = () => tx.select(columns).from(users).innerJoin(roles, eq(roles.id, users.roleId)).innerJoin(units, eq(units.id, users.unitId));

  return {
    async list(f) {
      const where = whereFor(f);
      const [items, [{ total }]] = await Promise.all([
        base()
          .where(where)
          .orderBy(asc(users.fullName))
          .limit(f.pageSize)
          .offset((f.page - 1) * f.pageSize),
        tx.select({ total: sql<number>`count(*)::int` }).from(users).where(where),
      ]);
      return { items: items as ManagedUser[], total };
    },

    async get(id) {
      const [row] = await base().where(eq(users.id, id));
      return (row as ManagedUser) ?? null;
    },

    async create(u) {
      const [row] = await guarded(() => tx.insert(users).values(u).returning({ id: users.id }), unique);
      return row.id;
    },

    async update(id, { unlock, endSessions, ...patch }) {
      await guarded(
        () =>
          tx
            .update(users)
            .set({ ...patch, ...(endSessions ? { sessionVersion: sql`${users.sessionVersion} + 1` } : {}), updatedAt: new Date() })
            .where(eq(users.id, id)),
        unique,
      );
      if (unlock) await tx.execute(sql`select login_unlock(${id}::uuid)`);
    },

    async remove(id) {
      await guarded(() => tx.delete(users).where(eq(users.id, id)), {
        reference: "Pengguna ini sudah punya riwayat (aset, catatan, atau dokumen). Nonaktifkan saja akunnya.",
      });
    },

    people: (unitId) =>
      tx
        .select({ id: users.id, fullName: users.fullName, department: users.department, unitId: users.unitId })
        .from(users)
        .where(and(eq(users.isActive, true), unitId ? eq(users.unitId, unitId) : undefined))
        .orderBy(asc(users.fullName)),

    async findByLogin(login) {
      const [row] = await tx
        .select({ id: users.id, fullName: users.fullName, department: users.department, unitId: users.unitId })
        .from(users)
        .where(and(eq(users.isActive, true), sql`(${users.username} = ${login}::citext or ${users.email} = ${login}::citext)`));
      return row ?? null;
    },

    async person(id) {
      const [row] = await tx
        .select({ id: users.id, fullName: users.fullName, department: users.department, unitId: users.unitId })
        .from(users)
        .where(and(eq(users.id, id), eq(users.isActive, true)));
      return row ?? null;
    },
  };
};
