import Link from "@/components/elements/Link";
import type { ReactNode } from "react";
import { ButtonLink } from "@/components/elements/Button";
import { Chip } from "@/components/elements/Chip";
import { EmptyState } from "@/components/blocks/EmptyState";
import { TD, TH } from "@/components/sections/AssetTable";
import type { ScheduleRow } from "@/lib/api";
import { formatDate, formatRange, formatSlot } from "@/lib/format";
import { AGREED_VIA_LABEL, PM_STATUS_META } from "@/lib/labels";

/** Planned/overdue rows open the planning panel; the others go to the work page. */
function action(r: ScheduleRow, planHref: string, canWork: boolean): { label: string; href: string } | null {
  if (r.status === "done" || !canWork) return { label: "Lihat", href: `/maintenance/${r.id}` };
  if (r.status === "in_progress") return { label: "Lanjutkan", href: `/maintenance/${r.id}` };
  if (r.status === "agreed") return { label: "Kerjakan", href: `/maintenance/${r.id}` };
  if (r.status === "cancelled") return null;
  return { label: "Atur jadwal", href: planHref };
}

export function ScheduleTable({ rows, planHref, canWork, footer }: { rows: ScheduleRow[]; planHref: (id: string) => string; canWork: boolean; footer: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-card">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] border-collapse text-[14px] leading-5 text-ink">
          <thead>
            <tr>
              {["Nomor aset", "Pemakai", "Jadwal", "Batas waktu", "Ganti jadwal", "Teknisi", "Status", ""].map((h, i) => (
                <th key={i} scope="col" className={TH}>{h || <span className="sr-only">Aksi</span>}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr><td colSpan={8} className="p-5"><EmptyState title="Tidak ada jadwal di sini">Coba pilih filter lain.</EmptyState></td></tr>
            )}
            {rows.map((r) => {
              const a = action(r, planHref(r.id), canWork);
              const meta = PM_STATUS_META[r.status] ?? { label: r.status, tone: "neutral" as const };
              return (
                <tr key={r.id} className="group">
                  <td className={TD}>
                    <Link href={`/maintenance/${r.id}`} className="t-id">{r.assetNumber}</Link>
                    <span className="block t-caption text-ink-muted">{r.description ?? r.model ?? ""}</span>
                  </td>
                  <td className={TD}>{r.picName ?? "Stok IT"}<span className="block t-caption text-ink-muted">{r.picDepartment}</span></td>
                  <td className={TD}>
                    {r.plannedAt ? formatSlot(r.plannedAt) : formatDate(r.dueDate)}
                    <span className="block t-caption text-ink-muted">
                      {r.agreedWith ? `dengan ${r.agreedWith}${r.agreedVia ? ` · ${AGREED_VIA_LABEL[r.agreedVia] ?? r.agreedVia}` : ""}` : "belum disepakati"}
                    </span>
                  </td>
                  <td className={TD}>{formatRange(r.windowStart, r.windowEnd)}</td>
                  <td className={TD}><Chip tone={r.revisionCount >= r.maxRevisions ? "warning" : "neutral"}>{r.revisionCount} dari {r.maxRevisions}</Chip></td>
                  <td className={TD}>{r.technicianName ?? "—"}</td>
                  <td className={TD}><Chip tone={meta.tone}>{meta.label}</Chip></td>
                  <td className={TD}>{a && <ButtonLink variant="ghost" href={a.href} scroll={false} className="h-9">{a.label}</ButtonLink>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {footer}
    </div>
  );
}
