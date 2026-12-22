import { ButtonLink } from "@/components/elements/Button";
import { Icon } from "@/components/elements/Icon";
import { EmptyState } from "@/components/blocks/EmptyState";
import { KpiCard } from "@/components/blocks/KpiCard";
import { PageHeader } from "@/components/blocks/PageHeader";
import { Pagination } from "@/components/blocks/Pagination";
import { PillLink } from "@/components/blocks/PillLink";
import { CampaignPicker } from "@/components/sections/CampaignPicker";
import { ScheduleTable } from "@/components/sections/ScheduleTable";
import { api, requireCan, selectedUnit, type SchedulesView, type ScheduleTab } from "@/lib/api";
import { withFrom } from "@/lib/back";
import { formatNumber, formatRange } from "@/lib/format";

export interface MaintenanceParams { campaign?: string; tab?: string; page?: string; pageSize?: string }

const TABS: [ScheduleTab, string][] = [
  ["week", "Minggu ini"],
  ["planned", "Belum disepakati"],
  ["agreed", "Disepakati"],
  ["done", "Selesai"],
  ["overdue", "Terlambat"],
  ["all", "Semua"],
];

export async function MaintenanceScreen({ params }: { params: MaintenanceParams }) {
  const [session, unitId] = await Promise.all([requireCan("pm.view"), selectedUnit()]);
  const can = (p: string) => session.permissions.includes(p);
  const tab = (TABS.find(([k]) => k === params.tab)?.[0] ?? "week") as ScheduleTab;
  const view = await api<SchedulesView>("/pm/schedules", { unitId, campaignId: params.campaign, tab, page: params.page, pageSize: params.pageSize });

  const c = view.campaign;
  const href = (patch: Partial<MaintenanceParams>) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries({ campaign: c?.id, tab, page: params.page, pageSize: params.pageSize, ...patch })) if (v) qs.set(k, v);
    return `/maintenance${qs.size ? `?${qs}` : ""}`;
  };
  const templateButton = (
    <ButtonLink variant="secondary" href="/maintenance/templates">
      <Icon name="settings" /> Template checklist
    </ButtonLink>
  );
  const newButton = can("pm.create") && <ButtonLink variant="primary" href="/maintenance/campaigns/new"><Icon name="plus" />Buat kampanye</ButtonLink>;
  const page = Math.max(1, Number(params.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(params.pageSize) || 10));

  if (!c || !view.summary) {
    return (
      <>
        <PageHeader
          title="Maintenance"
          subtitle="Jadwal preventive maintenance per kampanye."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {templateButton}
              {newButton}
            </div>
          }
        />
        <EmptyState title="Belum ada kampanye maintenance" action={newButton}>
          Buat kampanye, mis. &ldquo;PM 2027 · Q1&rdquo;. Jadwal untuk setiap aset aktif disusun otomatis ke hari kerja.
        </EmptyState>
      </>
    );
  }
  const s = view.summary;

  return (
    <>
      <PageHeader
        title="Maintenance"
        subtitle={`${c.name} · ${formatRange(c.startDate, c.endDate)} · jadwal dibuat otomatis dari data aset`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <CampaignPicker campaigns={view.campaigns} value={c.id} />
            {templateButton}
            {newButton}
          </div>
        }
      />
      <section aria-label="Ringkasan PM" className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-4">
        <KpiCard label="Terjadwal" value={formatNumber(s.total)} sub={formatRange(c.startDate, c.endDate)} />
        <KpiCard label="Sudah disepakati" value={formatNumber(s.agreed)} sub="tanggal & jam fix" color="var(--primary)" />
        <KpiCard label="Minggu ini" value={formatNumber(s.thisWeek)} sub={formatRange(s.weekStart, s.weekEnd)} color="var(--accent)" />
        <KpiCard label="Selesai" value={formatNumber(s.done)} sub={`${s.total ? Math.round((s.done / s.total) * 100) : 0}% dari total`} color="var(--success-solid)" />
        <KpiCard label="Perlu jadwal ulang" value={formatNumber(s.missed)} sub="jam yang disepakati sudah lewat" color="var(--warning-solid)" />
        <KpiCard label="Terlambat" value={formatNumber(s.overdue)} sub="lewat batas waktu" color="var(--danger-fg)" />
      </section>
      <div role="group" aria-label="Saring jadwal" className="flex flex-wrap gap-2">
        {TABS.map(([k, label]) => (
          <PillLink key={k} href={href({ tab: k, page: undefined })} label={label} count={s.tabs[k]} pressed={tab === k} />
        ))}
      </div>
      <ScheduleTable
        rows={view.items}
        planHref={(id) => withFrom(`/maintenance/${id}/jadwal`, href({}))}
        canWork={can("pm.update")}
        footer={view.total > 0 && <Pagination page={page} pageSize={pageSize} total={view.total} noun="jadwal" href={(p) => href({ page: String(p) })} />}
      />
    </>
  );
}
