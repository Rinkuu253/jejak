import Link from "@/components/elements/Link";
import { logoutAction } from "@/actions/auth";
import { Avatar } from "@/components/elements/Avatar";
import { Button } from "@/components/elements/Button";
import { Icon } from "@/components/elements/Icon";
import { ThemeToggle } from "@/components/blocks/ThemeToggle";
import { QrScanner } from "@/components/sections/QrScanner";
import { UnitSelect } from "@/components/blocks/UnitSelect";
import { initials } from "@/lib/format";

interface Props {
  units: { id: string; name: string }[];
  unitValue: string;
  canSeeAll: boolean;
  user: { name: string; roleName: string };
  theme: "light" | "dark";
}

export function Topbar({ units, unitValue, canSeeAll, user, theme }: Props) {
  return (
    <div className="sticky top-0 z-30 box-border flex min-h-[var(--topbar-height)] items-center justify-between gap-3 border-b border-line bg-card px-4 py-2 md:px-8">
      <UnitSelect units={units} value={unitValue} canSeeAll={canSeeAll} />
      <div className="flex shrink-0 items-center gap-3">
        <QrScanner iconOnly />
        <ThemeToggle initial={theme} />
        <Link href="/account" title="Akun saya" className="focus-ring flex items-center gap-3 rounded-md text-ink no-underline hover:text-ink">
          <Avatar initials={initials(user.name)} />
          <span className="hidden flex-col md:flex">
            <span className="t-strong">{user.name}</span>
            <span className="block t-caption text-ink-muted">{user.roleName}</span>
          </span>
        </Link>
        <form action={logoutAction}>
          <Button type="submit" variant="ghost" icon aria-label="Keluar">
            <Icon name="logout" />
          </Button>
        </form>
      </div>
    </div>
  );
}
