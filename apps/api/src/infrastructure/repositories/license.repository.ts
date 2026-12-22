import { and, asc, eq, ilike, isNotNull, notInArray, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { LicenseAssignmentRow, LicenseRepository, LicenseRow } from "../../application/ports";
import type { Tx } from "../db/client";
import { guarded } from "../db/errors";
import { assets, emailAccounts, employees, licenseAssignments as seats, licenses, units } from "../db/schema";

const holder = alias(employees, "holder");
const like = (q: string) => `%${q.replace(/[%_\\]/g, "\\$&")}%`;

/** Same rule as `toRelease` in assignments(), over the raw tables. h is the owner of the email, not of the laptop. */
const inactive = sql`(e.is_active is false or m.is_active is false or a.status in ('lost', 'disposed') or h.is_active is false)`;
const toRelease = sql<number>`(select count(*)::int from license_assignments s
  left join employees e on e.id = s.employee_id
  left join email_accounts m on m.id = s.email_id
  left join assets a on a.id = s.asset_id
  left join employees h on h.id = m.employee_id
  where s.license_id = "licenses"."id" and ${inactive})`;
const used = sql<number>`(select count(*)::int from license_assignments s where s.license_id = "licenses"."id")`;
const daysLeft = sql<number | null>`("licenses"."expires_at" - (now() at time zone 'Asia/Jakarta')::date)`;

const STATE: Record<string, SQL> = {
  expired: sql`${daysLeft} < 0`,
  expiring: sql`${daysLeft} between 0 and 60`,
  over: sql`${used} > "licenses"."seats"`,
  available: sql`${used} < "licenses"."seats"`,
  release: sql`${toRelease} > 0`,
};

export const licenseRepository = (tx: Tx): LicenseRepository => {
  const select = (where: SQL | undefined) =>
    tx
      .select({
        id: licenses.id,
        unitId: licenses.unitId,
        unitCode: units.code,
        name: licenses.name,
        vendor: licenses.vendor,
        category: licenses.category,
        target: licenses.target,
        seats: licenses.seats,
        used,
        toRelease,
        startDate: licenses.startDate,
        expiresAt: licenses.expiresAt,
        daysLeft,
        contractNo: licenses.contractNo,
        note: licenses.note,
      })
      .from(licenses)
      .innerJoin(units, eq(units.id, licenses.unitId))
      .where(where)
      .orderBy(asc(sql`lower(${licenses.name})`), sql`${licenses.expiresAt} nulls last`, asc(licenses.id));

  return {
    async list(f) {
      const where = and(
        f.unitId ? eq(licenses.unitId, f.unitId) : undefined,
        f.category ? eq(licenses.category, f.category) : undefined,
        f.state ? STATE[f.state] : undefined,
        f.q ? or(...[licenses.name, licenses.vendor, licenses.contractNo, licenses.note].map((c) => ilike(c, like(f.q!)))) : undefined,
      );
      const [items, [{ total }]] = await Promise.all([
        select(where).limit(f.pageSize).offset((f.page - 1) * f.pageSize),
        tx.select({ total: sql<number>`count(*)::int` }).from(licenses).where(where),
      ]);
      return { items: items as LicenseRow[], total };
    },

    async vendors() {
      const rows = await tx.selectDistinct({ v: licenses.vendor }).from(licenses).where(isNotNull(licenses.vendor)).orderBy(licenses.vendor);
      return rows.map((r) => r.v!);
    },

    async get(id) {
      return ((await select(eq(licenses.id, id)))[0] as LicenseRow) ?? null;
    },

    async assignments(id) {
      const rows = await tx
        .select({
          id: seats.id,
          assetId: seats.assetId,
          assetNumber: assets.assetNumber,
          hostname: assets.hostname,
          emailId: seats.emailId,
          address: emailAccounts.address,
          employeeId: holder.id,
          employeeName: holder.fullName,
          department: holder.department,
          // A laptop of someone who left still needs its software until it changes hands; an email or a personal seat doesn't.
          toRelease: sql<boolean>`coalesce(${assets.status} in ('lost', 'disposed'), false) or coalesce(not ${emailAccounts.isActive}, false)
            or (${seats.assetId} is null and coalesce(not ${holder.isActive}, false))`,
          createdAt: seats.createdAt,
        })
        .from(seats)
        .leftJoin(assets, eq(assets.id, seats.assetId))
        .leftJoin(emailAccounts, eq(emailAccounts.id, seats.emailId))
        .leftJoin(holder, sql`${holder.id} = coalesce(${seats.employeeId}, ${assets.employeeId}, ${emailAccounts.employeeId})`)
        .where(eq(seats.licenseId, id))
        .orderBy(asc(sql`lower(coalesce(${assets.assetNumber}, ${emailAccounts.address}, ${holder.fullName}))`), asc(seats.id));
      return rows as LicenseAssignmentRow[];
    },

    candidates: (l) =>
      l.target === "email"
        ? tx
            .select({ id: emailAccounts.id, label: emailAccounts.address, holder: employees.fullName })
            .from(emailAccounts)
            .leftJoin(employees, eq(employees.id, emailAccounts.employeeId))
            .where(
              and(
                eq(emailAccounts.unitId, l.unitId),
                eq(emailAccounts.isActive, true),
                sql`not exists (select 1 from license_assignments s where s.license_id = ${l.id} and s.email_id = ${emailAccounts.id})`,
              ),
            )
            .orderBy(asc(emailAccounts.address))
        : tx
            .select({ id: assets.id, label: assets.assetNumber, holder: sql<string | null>`nullif(concat_ws(' · ', ${assets.hostname}, ${employees.fullName}), '')` })
            .from(assets)
            .leftJoin(employees, eq(employees.id, assets.employeeId))
            .where(
              and(
                eq(assets.unitId, l.unitId),
                notInArray(assets.status, ["lost", "disposed"]),
                sql`not exists (select 1 from license_assignments s where s.license_id = ${l.id} and s.asset_id = ${assets.id})`,
              ),
            )
            .orderBy(asc(assets.assetNumber)),

    forAsset: (assetId) =>
      tx
        .select({ id: licenses.id, name: licenses.name, expiresAt: licenses.expiresAt, daysLeft })
        .from(seats)
        .innerJoin(licenses, eq(licenses.id, seats.licenseId))
        .where(eq(seats.assetId, assetId))
        .orderBy(asc(licenses.name)),

    async create(e, by) {
      const [row] = await tx.insert(licenses).values({ ...e, createdBy: by, updatedBy: by }).returning({ id: licenses.id });
      return row.id;
    },

    async update(id, e, by) {
      await tx.update(licenses).set({ ...e, updatedBy: by, updatedAt: new Date() }).where(eq(licenses.id, id));
    },

    async remove(id) {
      await tx.delete(licenses).where(eq(licenses.id, id));
    },

    async assign(id, target, by) {
      await guarded(() => tx.insert(seats).values({ licenseId: id, ...target, createdBy: by }), { unique: "Lisensi ini sudah terpasang di sana" });
    },

    async release(id, assignmentId) {
      await tx.delete(seats).where(and(eq(seats.id, assignmentId), eq(seats.licenseId, id)));
    },
  };
};
