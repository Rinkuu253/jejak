import Link from "@/components/elements/Link";
import type { ReactNode } from "react";
import { ButtonLink } from "@/components/elements/Button";
import { Icon } from "@/components/elements/Icon";
import { EmptyState } from "@/components/blocks/EmptyState";
import { StatusChip } from "@/components/blocks/StatusChip";
import type { Asset } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { EVENT_META } from "@/lib/labels";

export const TH = "whitespace-nowrap border-b border-line px-4 py-3 text-left text-[12px] leading-4 font-semibold tracking-[0.04em] text-ink-muted uppercase";
export const TD = "border-b border-line-subtle px-4 py-3 align-top group-last:border-b-0";
const Sub = ({ children }: { children: ReactNode }) => <span className="block t-caption text-ink-muted">{children}</span>;

export function AssetTable({ rows, empty, footer }: { rows: Asset[]; empty: ReactNode; footer: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-card">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1180px] border-collapse text-[14px] leading-5 text-ink">
          <thead>
            <tr>
              {["Nomor aset", "Deskripsi", "Pemilik", "Dipakai oleh", "Lokasi", "Status", "Terakhir berubah"].map((h) => (
                <th key={h} scope="col" className={TH}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="p-5">{empty}</td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.id} className="group">
                <td className={TD}><Link href={`/assets/${encodeURIComponent(r.assetNumber)}`} className="t-id">{r.assetNumber}</Link></td>
                <td className={TD}>{r.description ?? "—"}<Sub>{[r.assetGroup, r.model].filter(Boolean).join(" · ")}</Sub></td>
                <td className={TD}>{r.owningDepartment ?? "—"}<Sub>{r.area ? `Area ${r.area}` : ""}</Sub></td>
                <td className={TD}>
                  {r.picName ?? (r.status === "available" ? "Stok IT" : r.status === "in_use" ? "Dipakai bersama" : "—")}
                  <Sub>{r.picDepartment}</Sub>
                </td>
                <td className={TD}>{r.location ?? "—"}</td>
                <td className={TD}><StatusChip status={r.status} />{r.criticality && <Sub>Tingkat kritis: {r.criticality}</Sub>}</td>
                <td className={TD}>
                  {r.lastEventType ? EVENT_META[r.lastEventType].label : "—"}
                  <Sub>{r.lastEventAt ? formatDate(r.lastEventAt) : ""}</Sub>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {footer}
    </div>
  );
}

export const NoAssets = ({ filtered, canImport }: { filtered: boolean; canImport: boolean }) =>
  filtered ? (
    <EmptyState title="Tidak ada aset yang cocok">Coba ubah kata kunci atau filter.</EmptyState>
  ) : (
    <EmptyState
      title="Belum ada aset di unit ini"
      action={canImport && <ButtonLink variant="primary" href="/assets/new" className="h-9"><Icon name="plus" />Tambah aset</ButtonLink>}
    >
      Tambah satu per satu, atau sekaligus lewat impor dari Excel.
    </EmptyState>
  );
