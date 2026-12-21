import type { ReactNode } from "react";

export function PageHeader({ title, subtitle, badge, actions, mono }: { title: string; subtitle?: ReactNode; badge?: ReactNode; actions?: ReactNode; mono?: boolean }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className={`m-0 ${mono ? "t-id-title" : "t-page-title"}`}>{title}</h1>
          {badge}
        </div>
        {subtitle && <p className="m-0 text-ink-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
    </header>
  );
}
