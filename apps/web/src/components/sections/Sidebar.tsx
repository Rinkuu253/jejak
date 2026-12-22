"use client";

import { usePathname } from "next/navigation";
import { BrandLockup } from "@/components/blocks/BrandLockup";
import { NavItem } from "@/components/blocks/NavItem";
import type { IconName } from "@/components/elements/Icon";

interface Item { menu: string; href: string; icon: IconName; label: string; match: (p: string) => boolean; ready?: boolean }

const MAIN: Item[] = [
  { menu: "home", href: "/", icon: "home", label: "Beranda", match: (p) => p === "/", ready: true },
  { menu: "assets", href: "/assets", icon: "list", label: "Data aset", match: (p) => p.startsWith("/assets"), ready: true },
  { menu: "assets", href: "/audits", icon: "check", label: "Audit fisik", match: (p) => p.startsWith("/audits"), ready: true },
  { menu: "record", href: "/record", icon: "plusCircle", label: "Catat perubahan", match: (p) => p.startsWith("/record"), ready: true },
  { menu: "pm", href: "/maintenance", icon: "wrench", label: "Maintenance", match: (p) => p.startsWith("/maintenance"), ready: true },
  { menu: "bitlocker", href: "/bitlocker", icon: "key", label: "BitLocker database", match: (p) => p.startsWith("/bitlocker"), ready: true },
  { menu: "network", href: "/network", icon: "network", label: "Daftar MAC", match: (p) => p.startsWith("/network"), ready: true },
  { menu: "email", href: "/emails", icon: "mail", label: "Database email", match: (p) => p.startsWith("/emails"), ready: true },
  { menu: "licenses", href: "/licenses", icon: "license", label: "Lisensi", match: (p) => p.startsWith("/licenses"), ready: true },
  { menu: "docs", href: "/documents", icon: "file", label: "Dokumen", match: (p) => p.startsWith("/documents"), ready: true },
  { menu: "report", href: "/reports", icon: "chart", label: "Laporan", match: (p) => p.startsWith("/reports"), ready: true },
];

const MASTER: Item[] = [
  { menu: "employees", href: "/employees", icon: "badge", label: "Karyawan", match: (p) => p.startsWith("/employees"), ready: true },
  { menu: "users", href: "/users", icon: "users", label: "Pengguna", match: (p) => p.startsWith("/users"), ready: true },
  { menu: "roles", href: "/roles", icon: "shield", label: "Role & hak akses", match: (p) => p.startsWith("/roles"), ready: true },
  { menu: "units", href: "/units", icon: "building", label: "Unit", match: (p) => p.startsWith("/units"), ready: true },
  { menu: "models", href: "/laptop-models", icon: "laptop", label: "Merek & tipe laptop", match: (p) => p.startsWith("/laptop-models"), ready: true },
  { menu: "kb", href: "/knowledge", icon: "book", label: "Panduan & knowledge", match: (p) => p.startsWith("/knowledge"), ready: true },
];

export function Sidebar({ unitName, permissions }: { unitName: string; permissions: string[] }) {
  const path = usePathname();
  // Menus without "Lihat" don't show up at all.
  const visible = (items: Item[]) => items.filter((i) => permissions.includes(`${i.menu}.view`));
  const master = visible(MASTER);
  const render = (i: Item) => (
    <NavItem key={i.href} href={i.href} icon={i.icon} label={i.label} active={i.match(path)} disabled={!i.ready} />
  );
  return (
    <nav aria-label="Menu utama" className="box-border flex max-w-full flex-row items-center gap-1 overflow-x-auto bg-nav px-3 py-2 text-nav-ink md:sticky md:top-0 md:h-screen md:flex-[0_0_var(--nav-width)] md:flex-col md:items-stretch md:gap-1 md:overflow-y-auto md:px-4 md:py-6">
      <div className="hidden px-2 pb-5 md:block">
        <BrandLockup sub={unitName} />
      </div>
      {visible(MAIN).map(render)}
      {master.length > 0 && (
        <>
          <span className="hidden px-3 pt-4 pb-1 text-[12px] leading-4 font-semibold tracking-[0.06em] text-nav-ink-muted md:block">MASTER DATA</span>
          {master.map(render)}
        </>
      )}
    </nav>
  );
}
