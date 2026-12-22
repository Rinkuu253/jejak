import Link from "@/components/elements/Link";
import { Card } from "@/components/elements/Card";
import type { DashboardData } from "@/lib/api";
import { formatNumber } from "@/lib/format";

const ROW = "flex justify-between gap-3 border-b border-line-subtle py-2.5 text-ink no-underline last:border-b-0 hover:text-ink";

export function TodoList({ summary: s, canDocs }: { summary: DashboardData["summary"]; canDocs: boolean }) {
  const items = [
    { label: "Perbaikan lebih dari 14 hari", n: s.repairOver14Days, href: "/assets?status=repair", color: "var(--warning-fg)" },
    { label: "Aset di stok lebih dari 30 hari", n: s.stockOver30Days, href: "/assets?status=available" },
    { label: "Dokumen menunggu tanda tangan", n: s.docsWaiting, href: canDocs ? "/documents" : undefined, color: "var(--warning-fg)" },
    { label: "PM terlambat", n: s.pmOverdue, href: "/maintenance?tab=overdue", color: "var(--danger-fg)" },
    { label: "PM jatuh tempo 30 hari ke depan", n: s.pmDueIn30Days, href: "/maintenance?tab=planned" },
  ];
  return (
    <Card as="section" aria-labelledby="h-todo" className="gap-0">
      <h2 id="h-todo" className="t-section m-0 mb-2">Perlu ditindaklanjuti</h2>
      {items.map((i) => {
        const body = (
          <>
            <span>{i.label}</span>
            <b style={{ color: i.n > 0 ? i.color : undefined }}>{formatNumber(i.n)}</b>
          </>
        );
        return i.href ? (
          <Link key={i.label} href={i.href} className={ROW}>{body}</Link>
        ) : (
          <div key={i.label} className={ROW}>{body}</div>
        );
      })}
    </Card>
  );
}
