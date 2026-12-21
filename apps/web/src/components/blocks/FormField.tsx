import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function FormField({ label, hint, children, className, hideLabel }: { label: string; hint?: string; children: ReactNode; className?: string; hideLabel?: boolean }) {
  return (
    <label className={cn("flex min-w-0 flex-col gap-1", className)}>
      <span className={hideLabel ? "sr-only" : "text-[13px] leading-[18px] font-medium"}>{label}</span>
      {children}
      {hint && <span className="text-[12px] leading-4 text-ink-muted">{hint}</span>}
    </label>
  );
}
