import { and, eq, isNotNull, sql, type SQL } from "drizzle-orm";
import type { DashboardRepository, DashboardSummary } from "../../application/ports";
import { ASSET_STATUSES } from "../../domain/values";
import type { Tx } from "../db/client";
import { assets, documents, employees, pmSchedules } from "../db/schema";

/** When the asset last changed status (falls back to when it was created). */
const statusSince = sql`coalesce((select max(e.occurred_at) from asset_events e
  where e.asset_id = "assets"."id" and e.after_state ? 'status'), "assets"."created_at")`;

export const dashboardRepository = (tx: Tx): DashboardRepository => ({
  async summary(unitId) {
    const scope = unitId ? eq(assets.unitId, unitId) : undefined;
    const count = async (...extra: (SQL | undefined)[]) => {
      const [r] = await tx.select({ n: sql<number>`count(*)::int` }).from(assets).where(and(scope, ...extra));
      return r.n;
    };

    const pmCount = async (...extra: (SQL | undefined)[]) => {
      const [r] = await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(pmSchedules)
        .where(and(unitId ? eq(pmSchedules.unitId, unitId) : undefined, ...extra));
      return r.n;
    };

    const [byStatus, usage, addedThisMonth, repairOver14Days, stockOver30Days, lostThisYear, [waiting], pmOverdue, pmDueIn30Days] = await Promise.all([
      tx.select({ status: assets.status, n: sql<number>`count(*)::int` }).from(assets).where(scope).groupBy(assets.status),
      tx
        .select({ department: employees.department, n: sql<number>`count(*)::int` })
        .from(assets)
        .innerJoin(employees, eq(employees.id, assets.employeeId))
        .where(and(scope, eq(assets.status, "in_use"), isNotNull(employees.department)))
        .groupBy(employees.department)
        .orderBy(sql`count(*) desc`)
        .limit(6),
      count(sql`"assets"."created_at" >= date_trunc('month', now())`),
      count(eq(assets.status, "repair"), sql`${statusSince} < now() - interval '14 days'`),
      count(eq(assets.status, "available"), sql`${statusSince} < now() - interval '30 days'`),
      count(eq(assets.status, "lost"), sql`${statusSince} >= date_trunc('year', now())`),
      tx
        .select({ n: sql<number>`count(*)::int` })
        .from(documents)
        .where(and(unitId ? eq(documents.unitId, unitId) : undefined, eq(documents.status, "waiting_signature"))),
      pmCount(eq(pmSchedules.status, "overdue")),
      pmCount(
        sql`${pmSchedules.status} in ('planned', 'agreed')`,
        sql`${pmSchedules.dueDate} >= current_date`,
        sql`${pmSchedules.dueDate} <= current_date + interval '30 days'`,
      ),
    ]);

    const counts = Object.fromEntries(ASSET_STATUSES.map((s) => [s, 0])) as DashboardSummary["counts"];
    for (const r of byStatus) counts[r.status] = r.n;

    return {
      counts,
      total: Object.values(counts).reduce((a, b) => a + b, 0),
      addedThisMonth,
      repairOver14Days,
      stockOver30Days,
      docsWaiting: waiting.n,
      lostThisYear,
      pmOverdue,
      pmDueIn30Days,
      usageByDepartment: usage.map((u) => ({ department: u.department!, count: u.n })),
    };
  },
});
