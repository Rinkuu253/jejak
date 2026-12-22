import Link from "@/components/elements/Link";
import type { ReactNode } from "react";
import { Avatar } from "@/components/elements/Avatar";
import { Chip } from "@/components/elements/Chip";
import { EmptyState } from "@/components/blocks/EmptyState";
import { TD as CELL, TH } from "@/components/sections/AssetTable";
import type { ManagedUser } from "@/lib/api";
import { formatDateTime, initials } from "@/lib/format";
import { cn } from "@/lib/cn";

const TD = cn(CELL, "align-middle");

export const isLocked = (u: Pick<ManagedUser, "lockedUntil">) => !!u.lockedUntil && new Date(u.lockedUntil) > new Date();

export function UserStatusChip({ user }: { user: ManagedUser }) {
  if (!user.isActive) return <Chip tone="danger">Nonaktif</Chip>;
  if (isLocked(user)) return <Chip tone="warning">Terkunci</Chip>;
  return <Chip tone="success">Aktif</Chip>;
}

export function UsersTable({ users, hrefFor, footer }: { users: ManagedUser[]; hrefFor: (id: string) => string; footer: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-card">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-[14px] leading-5 text-ink">
          <thead>
            <tr>
              {["Nama", "Username", "Role", "Unit", "Status", "Terakhir masuk"].map((h) => (
                <th key={h} scope="col" className={TH}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {users.length === 0 && (
              <tr><td colSpan={6} className="p-5"><EmptyState title="Tidak ada pengguna yang cocok">Coba ubah kata kunci atau filter.</EmptyState></td></tr>
            )}
            {users.map((u) => (
              <tr key={u.id} className="group">
                <td className={TD}>
                  <Link href={hrefFor(u.id)} scroll={false} className="flex min-h-[var(--control-height)] items-center gap-3 no-underline">
                    <Avatar initials={initials(u.fullName)} />
                    <span>
                      <span className="t-strong block text-primary">{u.fullName}</span>
                      <span className="block t-caption text-ink-muted">{u.email ?? u.department ?? ""}</span>
                    </span>
                  </Link>
                </td>
                <td className={TD}><span className="t-id font-normal">{u.username}</span></td>
                <td className={TD}><Chip tone="accent">{u.roleName}</Chip></td>
                <td className={TD}>{u.unitName}</td>
                <td className={TD}><UserStatusChip user={u} /></td>
                <td className={TD}>{u.lastLoginAt ? formatDateTime(u.lastLoginAt) : "Belum pernah"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {footer}
    </div>
  );
}
