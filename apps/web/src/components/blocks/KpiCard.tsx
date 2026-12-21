import { Card } from "@/components/elements/Card";

export function KpiCard({ label, value, sub, color }: { label: string; value: string; sub: string; color?: string }) {
  return (
    <Card className="gap-1.5">
      <span className="t-label text-ink-muted">{label}</span>
      <span className="text-[28px] leading-[34px] font-semibold" style={{ color }}>
        {value}
      </span>
      <span className="t-caption text-ink-muted">{sub}</span>
    </Card>
  );
}
