import { Card } from "@/components/elements/Card";
import type { DashboardData } from "@/lib/api";
import { formatNumber } from "@/lib/format";

const ROWS = [
  { key: "in_use", label: "Dipakai", color: "var(--primary)" },
  { key: "available", label: "Tersedia di stok", color: "var(--success-solid)" },
  { key: "repair", label: "Dalam perbaikan", color: "var(--warning-solid)" },
  { key: "lost", label: "Hilang", color: "var(--danger-fg)" },
] as const;

export function StatusBreakdown({ summary }: { summary: DashboardData["summary"] }) {
  const total = summary.total || 1;
  return (
    <Card as="section" aria-labelledby="h-status">
      <h2 id="h-status" className="t-section m-0">Status aset</h2>
      <div className="flex h-2.5 overflow-hidden rounded-full bg-line-subtle">
        {ROWS.map((r) => (
          <div key={r.key} style={{ width: `${(summary.counts[r.key] / total) * 100}%`, background: r.color }} />
        ))}
      </div>
      <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
        {ROWS.map((r) => (
          <li key={r.key} className="flex items-center gap-2.5">
            <span className="size-2.5 rounded-[3px]" style={{ background: r.color }} />
            <span className="flex-1">{r.label}</span>
            <b>{formatNumber(summary.counts[r.key])}</b>
          </li>
        ))}
      </ul>
    </Card>
  );
}
