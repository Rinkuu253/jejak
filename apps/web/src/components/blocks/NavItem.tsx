import Link from "@/components/elements/Link";
import { Icon, type IconName } from "@/components/elements/Icon";
import { cn } from "@/lib/cn";

const BASE = "flex min-h-[var(--control-height)] shrink-0 items-center gap-2.5 rounded-md px-3 text-[14px] leading-5 whitespace-nowrap no-underline";

export function NavItem({ href, icon, label, active, disabled }: { href: string; icon: IconName; label: string; active?: boolean; disabled?: boolean }) {
  if (disabled) {
    return (
      <span aria-disabled="true" title="Segera hadir" className={cn(BASE, "cursor-not-allowed text-nav-ink-muted opacity-60")}>
        <Icon name={icon} size={18} />
        {label}
      </span>
    );
  }
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        BASE,
        "text-nav-ink hover:bg-white/10 hover:text-on-nav focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-nav",
        active && "bg-accent font-medium text-on-accent hover:bg-accent hover:text-on-accent",
      )}
    >
      <Icon name={icon} size={18} />
      {label}
    </Link>
  );
}
