import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { NavProgress } from "@/components/blocks/NavProgress";
import { Sidebar } from "@/components/sections/Sidebar";
import { Topbar } from "@/components/sections/Topbar";
import { getUnits, requireSession, selectedUnit } from "@/lib/api";
import { THEME_COOKIE } from "@/lib/cookies";

/** Sidebar + top bar frame shared by every signed-in screen. */
export async function AppShell({ children }: { children: ReactNode }) {
  const [session, units, unitId, jar] = await Promise.all([requireSession(), getUnits(), selectedUnit(), cookies()]);
  const canSeeAll = !session.unitId;
  const current = session.unitId ?? unitId;
  const unitName = units.find((u) => u.id === current)?.name ?? (canSeeAll ? "Semua unit" : "");
  const theme = jar.get(THEME_COOKIE)?.value === "dark" ? "dark" : "light";

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <NavProgress />
      <Sidebar unitName={unitName} permissions={session.permissions} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar units={units} unitValue={current ?? "all"} canSeeAll={canSeeAll} user={session} theme={theme} />
        <main className="box-border flex min-w-0 flex-1 flex-col gap-5 px-4 pt-5 pb-6 md:px-8 md:pt-7 md:pb-8">{children}</main>
        <footer className="px-4 pb-5 text-center text-[12px] leading-4 text-ink-muted md:px-8">Created with SatuInti</footer>
      </div>
    </div>
  );
}
