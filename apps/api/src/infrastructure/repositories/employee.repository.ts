import { and, asc, eq, ilike, isNotNull, isNull, or, sql, type SQL } from "drizzle-orm";
import type { EmployeeRepository, EmployeeRow } from "../../application/ports";
import type { Tx } from "../db/client";
import { guarded } from "../db/errors";
import { assets, emailAccounts, employees, laptopModels, licenseAssignments, licenses, units, users } from "../db/schema";

const like = (q: string) => `%${q.replace(/[%_\\]/g, "\\$&")}%`;
const assetCount = sql<number>`(select count(*)::int from assets a where a.employee_id = "employees"."id")`;
const assetNumbers = sql<string[]>`(select coalesce(json_agg(a.asset_number order by a.asset_number), '[]'::json) from assets a where a.employee_id = "employees"."id")`;
const emailCount = sql<number>`(select count(*)::int from email_accounts m where m.employee_id = "employees"."id")`;
const stillHolding = sql`(exists (select 1 from assets a where a.employee_id = "employees"."id")
  or exists (select 1 from email_accounts m where m.employee_id = "employees"."id" and m.is_active)
  or exists (select 1 from license_assignments la where la.employee_id = "employees"."id"))`;
const UNIQUE = { unique: "NIK ini sudah dipakai karyawan lain di unit yang sama" };
const IN_USE = { reference: "Karyawan ini masih tercatat memegang aset, email, atau lisensi. Nonaktifkan saja, atau gabungkan kalau datanya dobel." };

const ref = {
  id: employees.id,
  unitId: employees.unitId,
  fullName: employees.fullName,
  employeeNo: employees.employeeNo,
  department: employees.department,
  isActive: employees.isActive,
};

export const employeeRepository = (tx: Tx): EmployeeRepository => {
  const select = (where: SQL | undefined) =>
    tx
      .select({ ...ref, unitCode: units.code, jobTitle: employees.jobTitle, note: employees.note, assetCount, emailCount })
      .from(employees)
      .innerJoin(units, eq(units.id, employees.unitId))
      .where(where)
      .orderBy(asc(sql`lower(${employees.fullName})`), asc(employees.id));

  return {
    async list(f) {
      const where = and(
        f.unitId ? eq(employees.unitId, f.unitId) : undefined,
        f.department ? eq(employees.department, f.department) : undefined,
        f.status === "active" ? eq(employees.isActive, true) : undefined,
        f.status === "inactive" ? eq(employees.isActive, false) : undefined,
        f.status === "holding" ? and(eq(employees.isActive, false), stillHolding) : undefined,
        f.q ? or(...[employees.fullName, employees.employeeNo, employees.department, employees.jobTitle, employees.note].map((c) => ilike(c, like(f.q!)))) : undefined,
      );
      const [items, [{ total }]] = await Promise.all([
        select(where).limit(f.pageSize).offset((f.page - 1) * f.pageSize),
        tx.select({ total: sql<number>`count(*)::int` }).from(employees).where(where),
      ]);
      return { items: items as EmployeeRow[], total };
    },

    async get(id) {
      return ((await select(eq(employees.id, id)))[0] as EmployeeRow) ?? null;
    },

    async holdings(id) {
      const [held, emails, licensed] = await Promise.all([
        tx
          .select({
            id: assets.id,
            assetNumber: assets.assetNumber,
            model: sql<string | null>`coalesce(nullif(concat_ws(' ', ${laptopModels.brand}, ${laptopModels.name}), ''), ${assets.description})`,
            hostname: assets.hostname,
            status: assets.status,
          })
          .from(assets)
          .leftJoin(laptopModels, eq(laptopModels.id, assets.laptopModelId))
          .where(eq(assets.employeeId, id))
          .orderBy(asc(assets.assetNumber)),
        tx
          .select({ id: emailAccounts.id, address: emailAccounts.address, kind: emailAccounts.kind, isActive: emailAccounts.isActive })
          .from(emailAccounts)
          .where(eq(emailAccounts.employeeId, id))
          .orderBy(asc(emailAccounts.address)),
        tx
          .select({ id: licenses.id, name: licenses.name, via: sql<string | null>`coalesce(${assets.assetNumber}, ${emailAccounts.address})` })
          .from(licenseAssignments)
          .innerJoin(licenses, eq(licenses.id, licenseAssignments.licenseId))
          .leftJoin(assets, eq(assets.id, licenseAssignments.assetId))
          .leftJoin(emailAccounts, eq(emailAccounts.id, licenseAssignments.emailId))
          .where(or(eq(licenseAssignments.employeeId, id), eq(assets.employeeId, id), eq(emailAccounts.employeeId, id)))
          .orderBy(asc(licenses.name)),
      ]);
      return { assets: held, emails, licenses: licensed };
    },

    options: (withAssets) =>
      tx
        .select({ ...ref, unitCode: units.code, holding: withAssets ? assetNumbers : sql<string[]>`'[]'::json` })
        .from(employees)
        .innerJoin(units, eq(units.id, employees.unitId))
        .where(eq(employees.isActive, true))
        .orderBy(asc(sql`lower(${employees.fullName})`), asc(employees.id)),

    byName: (name, unitId) =>
      tx
        .select(ref)
        .from(employees)
        .where(and(eq(employees.unitId, unitId), sql`lower(${employees.fullName}) = lower(${name})`))
        .orderBy(asc(employees.createdAt)),

    async byUser(userId) {
      return (await tx.select(ref).from(employees).where(eq(employees.userId, userId)))[0] ?? null;
    },

    async linkUser(id, userId) {
      await tx.update(employees).set({ userId }).where(and(eq(employees.id, id), isNull(employees.userId)));
    },

    async departments(unitId) {
      const [a, b] = await Promise.all([
        tx.selectDistinct({ v: employees.department }).from(employees).where(and(unitId ? eq(employees.unitId, unitId) : undefined, isNotNull(employees.department))),
        tx.selectDistinct({ v: users.department }).from(users).where(and(unitId ? eq(users.unitId, unitId) : undefined, isNotNull(users.department))),
      ]);
      return [...new Set([...a, ...b].map((x) => x.v!).filter(Boolean))].sort((x, y) => x.localeCompare(y, "id"));
    },

    async jobTitles() {
      const rows = await tx.selectDistinct({ v: employees.jobTitle }).from(employees).where(isNotNull(employees.jobTitle)).orderBy(employees.jobTitle);
      return rows.map((r) => r.v!);
    },

    async create(e) {
      const [row] = await guarded(() => tx.insert(employees).values(e).returning({ id: employees.id }), UNIQUE);
      return row.id;
    },

    async update(id, e) {
      await guarded(() => tx.update(employees).set({ ...e, updatedAt: new Date() }).where(eq(employees.id, id)), UNIQUE);
    },

    async merge(id, intoId) {
      await tx.update(assets).set({ employeeId: intoId }).where(eq(assets.employeeId, id));
      await tx.update(emailAccounts).set({ employeeId: intoId }).where(eq(emailAccounts.employeeId, id));
      // Both may have the same licence: that is one seat once they are one person.
      await tx.execute(sql`delete from license_assignments a using license_assignments b
        where a.employee_id = ${id}::uuid and b.employee_id = ${intoId}::uuid and a.license_id = b.license_id`);
      await tx.update(licenseAssignments).set({ employeeId: intoId }).where(eq(licenseAssignments.employeeId, id));
      const [{ userId, employeeNo, department, jobTitle }] = await tx
        .select({ userId: employees.userId, employeeNo: employees.employeeNo, department: employees.department, jobTitle: employees.jobTitle })
        .from(employees)
        .where(eq(employees.id, id));
      await guarded(() => tx.delete(employees).where(eq(employees.id, id)), IN_USE);
      // Fill only what the kept one is missing.
      await tx
        .update(employees)
        .set({
          userId: sql`coalesce(${employees.userId}, ${userId}::uuid)`,
          employeeNo: sql`coalesce(${employees.employeeNo}, ${employeeNo}::text)`,
          department: sql`coalesce(${employees.department}, ${department}::text)`,
          jobTitle: sql`coalesce(${employees.jobTitle}, ${jobTitle}::text)`,
          updatedAt: new Date(),
        })
        .where(eq(employees.id, intoId));
    },

    async remove(id) {
      await guarded(() => tx.delete(employees).where(eq(employees.id, id)), IN_USE);
    },
  };
};
