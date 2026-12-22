"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * Thin bar at the top while the next page loads. Used instead of a loading.tsx: in production builds that boundary
 * sometimes left the router stuck on the old page (Next 15.5), so filters, tabs and form steps needed a second click.
 */
export function NavProgress() {
  const url = `${usePathname()}?${useSearchParams()}`;
  const [busy, setBusy] = useState(false);

  useEffect(() => setBusy(false), [url]);
  useEffect(() => {
    if (!busy) return;
    const giveUp = setTimeout(() => setBusy(false), 15_000);
    return () => clearTimeout(giveUp);
  }, [busy]);
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || a.target === "_blank" || a.hasAttribute("download")) return;
      const to = new URL(a.href, window.location.href);
      if (to.origin !== window.location.origin || to.pathname.startsWith("/api/")) return;
      if (to.pathname === window.location.pathname && to.search === window.location.search) return;
      setBusy(true);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  if (!busy) return null;
  return (
    <div role="progressbar" aria-label="Memuat halaman" className="fixed inset-x-0 top-0 z-50 h-[3px] overflow-hidden bg-primary-soft">
      <div className="jj-nav h-full w-2/5 bg-primary" />
    </div>
  );
}
