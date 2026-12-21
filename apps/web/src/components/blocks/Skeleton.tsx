import { Logo } from "@/components/elements/Logo";

/** Grey rows shaped like the table that is loading, so the page doesn't jump when data arrives. */
export function TableSkeleton({ label, columns = [1.4, 1, 1, 0.6], rows = 6 }: { label: string; columns?: number[]; rows?: number }) {
  return (
    <div role="status" aria-label={label} className="rounded-lg border border-line bg-card px-4 py-3">
      <div className="flex items-center gap-2.5 pb-2">
        <Logo size={28} ripple />
        <span className="t-label text-ink-muted">{label}</span>
      </div>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="grid gap-4 border-b border-line-subtle py-3 last:border-b-0" style={{ gridTemplateColumns: columns.map((c) => `${c}fr`).join(" ") }}>
          {columns.map((_, j) => (
            <span key={j} className="jj-skel" />
          ))}
        </div>
      ))}
    </div>
  );
}
