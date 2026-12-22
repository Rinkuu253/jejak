import { and, asc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import type { EmailRepository, EmailRow } from "../../application/ports";
import type { Tx } from "../db/client";
import { guarded } from "../db/errors";
import { emailAccounts as emails, employees, units } from "../db/schema";

const like = (q: string) => `%${q.replace(/[%_\\]/g, "\\$&")}%`;
// Unique across units, so the other row may be one this session can't see.
const UNIQUE = { unique: "Alamat email ini sudah tercatat (mungkin di unit lain)" };

export const emailRepository = (tx: Tx): EmailRepository => {
  const select = (where: SQL | undefined) =>
    tx
      .select({
        id: emails.id,
        unitId: emails.unitId,
        unitCode: units.code,
        address: emails.address,
        kind: emails.kind,
        employeeId: emails.employeeId,
        employeeName: employees.fullName,
        department: employees.department,
        employeeActive: employees.isActive,
        isActive: emails.isActive,
        note: emails.note,
        licenses: sql<string[]>`array(select l.name from license_assignments la join licenses l on l.id = la.license_id
          where la.email_id = "email_accounts"."id" order by l.name)`,
      })
      .from(emails)
      .innerJoin(units, eq(units.id, emails.unitId))
      .leftJoin(employees, eq(employees.id, emails.employeeId))
      .where(where)
      .orderBy(asc(sql`lower(${emails.address})`));

  return {
    async list(f) {
      const where = and(
        f.unitId ? eq(emails.unitId, f.unitId) : undefined,
        f.active === undefined ? undefined : eq(emails.isActive, f.active),
        f.kind ? eq(emails.kind, f.kind) : undefined,
        f.department ? eq(employees.department, f.department) : undefined,
        f.q ? or(...[emails.address, employees.fullName, employees.department, emails.note].map((c) => ilike(c, like(f.q!)))) : undefined,
      );
      const [items, [{ total }]] = await Promise.all([
        select(where).limit(f.pageSize).offset((f.page - 1) * f.pageSize),
        tx.select({ total: sql<number>`count(*)::int` }).from(emails).leftJoin(employees, eq(employees.id, emails.employeeId)).where(where),
      ]);
      return { items: items as EmailRow[], total };
    },

    async get(id) {
      return ((await select(eq(emails.id, id)))[0] as EmailRow) ?? null;
    },

    async create(e, by) {
      const [row] = await guarded(() => tx.insert(emails).values({ ...e, createdBy: by, updatedBy: by }).returning({ id: emails.id }), UNIQUE);
      return row.id;
    },

    async update(id, e, by) {
      await guarded(() => tx.update(emails).set({ ...e, updatedBy: by, updatedAt: new Date() }).where(eq(emails.id, id)), UNIQUE);
    },

    async remove(id) {
      await tx.delete(emails).where(eq(emails.id, id));
    },
  };
};
