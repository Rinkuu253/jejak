import { sql } from "drizzle-orm";
import type { ReportRepository } from "../../application/ports";
import type { Tx } from "../db/client";

/** Same expression as the asset list: the model is not a column. */
const model = sql`coalesce(
  (select concat_ws(' ', lm.brand, lm.name) from laptop_models lm where lm.id = a.laptop_model_id),
  nullif(trim(concat_ws(' ', a.spec->>'manufacture', a.spec->>'machine_device_name')), ''),
  a.device_info->>'model')`;
/** Year the device was made, else the year it started being used. */
const year = sql`nullif(coalesce(a.spec->>'manufacturer_year', a.spec->>'start_using_year'), '')::int`;

const rowsOf = <T>(res: unknown) => res as unknown as T[];
const jakartaDate = (col: ReturnType<typeof sql>) => sql`((${col}) at time zone 'Asia/Jakarta')::date`;

export const reportRepository = (tx: Tx): ReportRepository => ({
  async compliance(campaignId) {
    const [r] = rowsOf<Record<string, number>>(
      await tx.execute(sql`
        select
          count(*) filter (where s.status <> 'cancelled')::int as total,
          count(*) filter (where s.status = 'done' and ${jakartaDate(sql`s.finished_at`)} <= s.window_end)::int as on_time,
          count(*) filter (where s.status = 'done' and ${jakartaDate(sql`s.finished_at`)} > s.window_end)::int as late,
          count(*) filter (where s.status = 'overdue')::int as overdue,
          count(*) filter (where s.status in ('planned', 'agreed', 'in_progress'))::int as open,
          count(*) filter (where s.status = 'cancelled')::int as cancelled
        from pm_schedules s
        where ${campaignId ? sql`s.campaign_id = ${campaignId}::uuid` : sql`true`}`),
    );
    return {
      total: Number(r?.total ?? 0),
      onTime: Number(r?.on_time ?? 0),
      late: Number(r?.late ?? 0),
      overdue: Number(r?.overdue ?? 0),
      open: Number(r?.open ?? 0),
      cancelled: Number(r?.cancelled ?? 0),
    };
  },

  async ageBuckets() {
    const rows = rowsOf<{ bucket: string; n: number }>(
      await tx.execute(sql`
        select
          case
            when ${year} is null then 'unknown'
            when extract(year from now())::int - ${year} < 3 then 'lt3'
            when extract(year from now())::int - ${year} <= 5 then 'mid'
            else 'gt5'
          end as bucket,
          count(*)::int as n
        from assets a
        where a.status <> 'disposed'
        group by 1`),
    );
    const find = (k: string) => Number(rows.find((r) => r.bucket === k)?.n ?? 0);
    return { lt3: find("lt3"), mid: find("mid"), gt5: find("gt5"), unknown: find("unknown") };
  },

  async oldestAssets(limit) {
    const rows = rowsOf<Record<string, unknown>>(
      await tx.execute(sql`
        select a.asset_number, ${model} as model, ${year} as year,
               extract(year from now())::int - ${year} as age,
               coalesce(u.full_name, a.pic_name) as pic_name, a.asset_group
        from assets a
        left join users u on u.id = a.pic_user_id
        where a.status <> 'disposed' and ${year} is not null
        order by ${year} asc, a.asset_number asc
        limit ${limit}`),
    );
    return rows.map((r) => ({
      assetNumber: String(r.asset_number),
      model: (r.model as string | null) ?? null,
      year: Number(r.year),
      age: Number(r.age),
      picName: (r.pic_name as string | null) ?? null,
      group: (r.asset_group as string | null) ?? null,
    }));
  },

  async groupsDueForRefresh() {
    const rows = rowsOf<{ grp: string | null; n: number }>(
      await tx.execute(sql`
        select a.asset_group as grp, count(*)::int as n
        from assets a
        where a.status <> 'disposed' and ${year} is not null and extract(year from now())::int - ${year} > 5
        group by 1 order by n desc, 1 asc`),
    );
    return rows.map((r) => ({ group: r.grp, count: Number(r.n) }));
  },

  async problemAssets(campaignId, limit) {
    const rows = rowsOf<Record<string, unknown>>(
      await tx.execute(sql`
        select a.asset_number, ${model} as model, count(f.id)::int as findings,
               max(f.created_at) as last_at,
               (array_agg(f.description order by f.created_at desc))[1] as last_desc
        from pm_findings f
        join pm_schedules s on s.id = f.schedule_id
        join assets a on a.id = s.asset_id
        where ${campaignId ? sql`s.campaign_id = ${campaignId}::uuid` : sql`true`}
        group by a.id, a.asset_number, ${model}
        order by findings desc, last_at desc
        limit ${limit}`),
    );
    return rows.map((r) => ({
      assetNumber: String(r.asset_number),
      model: (r.model as string | null) ?? null,
      findings: Number(r.findings),
      lastAt: r.last_at ? new Date(r.last_at as string) : null,
      lastDescription: (r.last_desc as string | null) ?? null,
    }));
  },

  async problemItems(campaignId, limit) {
    const rows = rowsOf<Record<string, unknown>>(
      await tx.execute(sql`
        select i.label, i.item_group, count(*)::int as n
        from pm_results r
        join pm_checklist_items i on i.id = r.item_id
        join pm_schedules s on s.id = r.schedule_id
        where r.result = 'ng' and ${campaignId ? sql`s.campaign_id = ${campaignId}::uuid` : sql`true`}
        group by i.label, i.item_group
        order by n desc, i.label asc
        limit ${limit}`),
    );
    return rows.map((r) => ({ label: String(r.label), group: String(r.item_group), count: Number(r.n) }));
  },

  async scheduleRows(campaignId) {
    const rows = rowsOf<Record<string, unknown>>(
      await tx.execute(sql`
        select
          s.due_date, s.window_start, s.window_end, s.planned_at, s.status, s.overall_condition,
          s.finished_at, s.technician_id, t.full_name as technician_name, s.signed_by_name,
          a.asset_number, a.description as asset_description, ${model} as model,
          a.location, un.name as unit_name, coalesce(pic.full_name, a.pic_name) as pic_name, pic.department as pic_department,
          d.doc_number
        from pm_schedules s
        join assets a on a.id = s.asset_id
        join pm_campaigns c on c.id = s.campaign_id
        join units un on un.id = s.unit_id
        left join users pic on pic.id = a.pic_user_id
        left join users t on t.id = s.technician_id
        left join documents d on d.pm_schedule_id = s.id
        where s.campaign_id = ${campaignId}::uuid
        order by coalesce(((s.planned_at) at time zone 'Asia/Jakarta')::date, s.due_date), a.asset_number`),
    );
    return rows.map((r) => ({
      dueDate: String(r.due_date),
      windowStart: String(r.window_start),
      windowEnd: String(r.window_end),
      plannedAt: r.planned_at ? new Date(r.planned_at as string) : null,
      status: String(r.status),
      overallCondition: (r.overall_condition as string | null) ?? null,
      finishedAt: r.finished_at ? new Date(r.finished_at as string) : null,
      technicianName: (r.technician_name as string | null) ?? (r.signed_by_name as string | null) ?? null,
      assetNumber: String(r.asset_number),
      assetDescription: (r.asset_description as string | null) ?? null,
      model: (r.model as string | null) ?? null,
      location: (r.location as string | null) ?? null,
      unitName: String(r.unit_name),
      picName: (r.pic_name as string | null) ?? null,
      picDepartment: (r.pic_department as string | null) ?? null,
      reportNumber: (r.doc_number as string | null) ?? null,
    }));
  },
});
