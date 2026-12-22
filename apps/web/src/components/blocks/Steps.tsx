import type { ReactNode } from "react";
import { Icon } from "@/components/elements/Icon";
import { cn } from "@/lib/cn";

export interface Step { label: string; done: boolean; note?: string; href?: string }

/**
 * Where a piece of work stands, and the one thing to do next. The first step that isn't done is the current one.
 * `title` + children is the next action; leave them out when the viewer can't act.
 */
export function WorkSteps({ label, steps, title, text, tone = "info", children }: {
  label: string;
  steps: Step[];
  title?: string;
  text?: ReactNode;
  tone?: "info" | "success";
  children?: ReactNode;
}) {
  const current = steps.findIndex((s) => !s.done);
  return (
    <section aria-label={label} className="overflow-hidden rounded-lg border border-line bg-card">
      <ol className="m-0 flex list-none flex-wrap gap-x-6 gap-y-3 px-5 py-4">
        {steps.map((s, i) => {
          const now = i === current;
          const name = <span className={cn("t-strong", !now && !s.done && "text-ink-muted")}>{s.label}</span>;
          return (
            <li key={s.label} aria-current={now ? "step" : undefined} className="flex flex-[1_1_150px] items-start gap-2.5">
              <span
                className={cn(
                  "box-border flex size-6 shrink-0 items-center justify-center rounded-full text-[12px] leading-4 font-semibold",
                  s.done ? "bg-success-bg text-success-fg" : now ? "bg-primary text-on-primary" : "border border-line-control text-ink-muted",
                )}
              >
                {s.done ? <Icon name="check" size={14} strokeWidth={3} /> : i + 1}
              </span>
              <span className="flex min-w-0 flex-col pt-0.5">
                {s.href ? <a href={s.href} className="text-ink no-underline hover:underline">{name}</a> : name}
                {s.done && <span className="sr-only">(sudah)</span>}
                {s.note && <span className="t-caption text-ink-muted">{s.note}</span>}
              </span>
            </li>
          );
        })}
      </ol>
      {title && (
        <div className={cn("flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-4", tone === "success" ? "bg-success-bg" : "bg-primary-soft")}>
          <div className="flex min-w-0 flex-[1_1_280px] flex-col gap-0.5">
            <b className={tone === "success" ? "text-success-fg" : undefined}>{title}</b>
            {text && <span className="t-label">{text}</span>}
          </div>
          {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
        </div>
      )}
    </section>
  );
}
