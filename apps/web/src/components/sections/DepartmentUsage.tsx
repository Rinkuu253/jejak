import { Card } from "@/components/elements/Card";
import type { DashboardData } from "@/lib/api";
import { formatNumber } from "@/lib/format";

export function DepartmentUsage({ rows }: { rows: DashboardData["summary"]["usageByDepartment"] }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <Card as="section" aria-labelledby="h-dept">
      <h2 id="h-dept" className="t-section m-0">Aset dipakai per departemen</h2>
      {rows.length === 0 ? (
        <p className="m-0 text-ink-muted">Belum ada aset yang dipakai.</p>
      ) : (
        <div className="t-label grid grid-cols-[110px_minmax(0,1fr)_44px] items-center gap-2.5">
          {rows.map((r) => (
            <div key={r.department} className="contents">
              <span className="truncate">{r.department}</span>
              <div className="h-2 rounded-full bg-primary" style={{ width: `${(r.count / max) * 100}%` }} />
              <span className="text-right">{formatNumber(r.count)}</span>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
