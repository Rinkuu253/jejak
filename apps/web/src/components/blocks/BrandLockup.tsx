import { Logo } from "@/components/elements/Logo";

/** Mark + "Jejak" + a second line (tagline or unit name). Sits on the dark nav surface. */
export function BrandLockup({ sub, large }: { sub: string; large?: boolean }) {
  return (
    <div className={large ? "flex items-center gap-3.5" : "flex items-center gap-2.5"}>
      <Logo size={large ? 52 : 36} label="Logo Jejak" />
      <div className="flex min-w-0 flex-col">
        <span className={large ? "text-[26px] leading-[30px] font-semibold tracking-[-0.01em] text-on-nav" : "text-[18px] leading-[22px] font-semibold text-on-nav"}>
          Jejak
        </span>
        <span className="truncate text-[12px] leading-4 text-nav-ink-muted">{sub}</span>
      </div>
    </div>
  );
}
