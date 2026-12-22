import Link from "@/components/elements/Link";
import { cn } from "@/lib/cn";

export function TabLink({ href, label, selected }: { href: string; label: string; selected: boolean }) {
  return (
    <Link
      href={href}
      scroll={false}
      role="tab"
      aria-selected={selected}
      className={cn(
        "focus-ring inline-flex min-h-[var(--tab-height)] items-center border-b-2 px-4 text-[14px] leading-5 font-medium no-underline",
        selected ? "border-primary text-primary" : "border-transparent text-ink-muted hover:text-ink",
      )}
    >
      {label}
    </Link>
  );
}
