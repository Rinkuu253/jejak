import type { ReactNode } from "react";
import { Logo } from "@/components/elements/Logo";

/** Faded tiles + one line + optional action, for lists with nothing in them. */
export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-line-control px-4 py-6 text-center">
      <Logo size={44} tone="soft" />
      <span className="t-strong">{title}</span>
      {children && <span className="t-label max-w-[480px] text-ink-muted">{children}</span>}
      {action}
    </div>
  );
}
