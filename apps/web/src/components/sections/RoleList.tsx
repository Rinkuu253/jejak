import Link from "@/components/elements/Link";
import { Card } from "@/components/elements/Card";
import type { Role } from "@/lib/api";
import { cn } from "@/lib/cn";

export function RoleList({ roles, selectedId }: { roles: Role[]; selectedId?: string }) {
  return (
    <Card as="section" flush aria-label="Daftar role" className="flex-[1_1_260px]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
        <h2 className="t-section m-0">Role</h2>
        <span className="t-caption text-ink-muted">{roles.length} role</span>
      </div>
      <ul className="m-0 flex list-none flex-col gap-1 p-2">
        {roles.map((r) => (
          <li key={r.id}>
            <Link
              href={`/roles?sel=${r.id}`}
              aria-current={r.id === selectedId ? "true" : undefined}
              className={cn(
                "focus-ring box-border flex min-h-16 w-full flex-col gap-0.5 rounded-md p-3 text-left text-ink no-underline hover:text-ink",
                r.id === selectedId ? "bg-primary-soft" : "hover:bg-page",
              )}
            >
              <span className="flex justify-between gap-2">
                <span className="t-strong">{r.name}</span>
                <span className="t-caption text-ink-muted">{r.userCount} pengguna</span>
              </span>
              <span className="t-caption text-ink-muted">{r.allUnits ? "Semua unit" : "Unit sendiri"}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
