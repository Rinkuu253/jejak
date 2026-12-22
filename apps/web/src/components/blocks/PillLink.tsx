import Link from "@/components/elements/Link";
import { cn } from "@/lib/cn";

export function PillLink({ href, label, count, pressed }: { href: string; label: string; count: number; pressed: boolean }) {
  return (
    <Link
      href={href}
      aria-pressed={pressed}
      className={cn(
        "focus-ring box-border inline-flex min-h-[var(--control-height)] items-center gap-2 rounded-full border px-4 text-[14px] leading-5 font-medium no-underline",
        pressed ? "border-ink bg-ink text-card hover:text-card" : "border-line-control bg-card text-ink hover:text-ink",
      )}
    >
      {label}
      <span className={cn("rounded-full px-[7px] text-[12px] leading-[18px] font-medium", pressed ? "bg-neutral-fg text-card" : "bg-neutral-bg text-neutral-fg")}>{count}</span>
    </Link>
  );
}
