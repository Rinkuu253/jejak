import { KpiCard } from "@/components/blocks/KpiCard";
import type { DashboardData } from "@/lib/api";
import { formatNumber } from "@/lib/format";

export function KpiRow({ summary: s }: { summary: DashboardData["summary"] }) {
  const pct = s.total ? Math.round((s.counts.in_use / s.total) * 100) : 0;
  return (
    <section aria-label="Ringkasan" className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-4">
      <KpiCard label="Total aset" value={formatNumber(s.total)} sub={`+${s.addedThisMonth} bulan ini`} />
      <KpiCard label="Dipakai" value={formatNumber(s.counts.in_use)} sub={`${pct}% dari total`} color="var(--primary)" />
      <KpiCard label="Tersedia di stok" value={formatNumber(s.counts.available)} sub="siap dipinjamkan" color="var(--success-solid)" />
      <KpiCard label="Dalam perbaikan" value={formatNumber(s.counts.repair)} sub={`${s.repairOver14Days} lebih dari 14 hari`} color="var(--warning-solid)" />
      <KpiCard label="Hilang" value={formatNumber(s.counts.lost)} sub={`${s.lostThisYear} tahun ini`} color="var(--danger-fg)" />
      <KpiCard label="Dokumen belum lengkap" value={formatNumber(s.docsWaiting)} sub="menunggu tanda tangan" color="var(--accent)" />
    </section>
  );
}
