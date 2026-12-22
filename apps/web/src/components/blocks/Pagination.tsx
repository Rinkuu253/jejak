import Link from "@/components/elements/Link";
import { Icon } from "@/components/elements/Icon";
import { PageSizeSelect } from "@/components/blocks/PageSizeSelect";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";

const CELL = "box-border inline-flex h-9 min-w-9 items-center justify-center rounded-md border px-2 text-[14px] leading-5 no-underline";

/** 1 … 4 5 6 … 20: first, last and the neighbours of the current page. */
function pages(current: number, last: number): (number | "…")[] {
  const keep = new Set([1, last, current - 1, current, current + 1].filter((p) => p >= 1 && p <= last));
  const out: (number | "…")[] = [];
  let prev = 0;
  for (const p of [...keep].sort((a, b) => a - b)) {
    if (p - prev > 1) out.push("…");
    out.push(p);
    prev = p;
  }
  return out;
}

/** Footer row inside a table card: "Menampilkan 1–10 dari 48 aset", rows per page, page links. */
export function Pagination({ page, pageSize, total, noun, href }: { page: number; pageSize: number; total: number; noun: string; href: (page: number) => string }) {
  const last = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const step = (target: number, label: string, icon: "chevronLeft" | "chevronRight") =>
    target < 1 || target > last ? (
      <span aria-hidden="true" className={cn(CELL, "border-line bg-card text-ink opacity-45")}><Icon name={icon} /></span>
    ) : (
      <Link href={href(target)} aria-label={label} className={cn(CELL, "border-line bg-card text-ink hover:text-ink")}><Icon name={icon} /></Link>
    );
  return (
    <nav aria-label="Halaman tabel" className="flex flex-wrap items-center justify-between gap-3 border-t border-line-subtle px-4 py-3">
      <span className="t-label text-ink-muted">
        Menampilkan <b className="text-ink">{from}–{to}</b> dari {formatNumber(total)} {noun}
      </span>
      <div className="flex flex-wrap items-center gap-4">
        <PageSizeSelect value={pageSize} />
        <div className="flex items-center gap-1">
          {step(page - 1, "Halaman sebelumnya", "chevronLeft")}
          {pages(page, last).map((p, i) =>
            p === "…" ? (
              <span key={`gap-${i}`} aria-hidden="true" className="px-1 text-ink-muted">…</span>
            ) : p === page ? (
              <span key={p} aria-current="page" className={cn(CELL, "border-primary bg-primary-soft font-semibold text-primary")}>{p}</span>
            ) : (
              <Link key={p} href={href(p)} className={cn(CELL, "border-line bg-card font-medium text-ink hover:text-ink")}>{p}</Link>
            ),
          )}
          {step(page + 1, "Halaman berikutnya", "chevronRight")}
        </div>
      </div>
    </nav>
  );
}
