import type { ReactNode } from "react";

export function DefinitionItem({ label, children, muted }: { label: string; children: ReactNode; muted?: boolean }) {
  return (
    <div>
      <dt className="t-caption text-ink-muted">{label}</dt>
      <dd className={`m-0 ${muted ? "text-ink-muted" : "t-strong"}`}>{children}</dd>
    </div>
  );
}
