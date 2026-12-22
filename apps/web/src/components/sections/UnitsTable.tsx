import Link from "@/components/elements/Link";
import { Chip } from "@/components/elements/Chip";
import { CopyButton } from "@/components/blocks/CopyButton";
import { TD as CELL, TH } from "@/components/sections/AssetTable";
import type { UnitDetail } from "@/lib/api";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/cn";

const TD = cn(CELL, "align-middle");

export function UnitsTable({ units }: { units: UnitDetail[] }) {
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-card">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-[14px] leading-5 text-ink">
          <thead>
            <tr>
              <th scope="col" className={TH}>Nama unit</th>
              <th scope="col" className={TH}>Kode</th>
              <th scope="col" className={`${TH} text-right`}>Pengguna</th>
              <th scope="col" className={`${TH} text-right`}>Aset</th>
              <th scope="col" className={TH}>Status</th>
              <th scope="col" className={TH}>ID unit</th>
            </tr>
          </thead>
          <tbody>
            {units.map((u) => (
              <tr key={u.id} className="group">
                <td className={TD}>
                  <Link href={`/units/${u.id}`} scroll={false} className="t-strong">{u.name}</Link>
                  {u.note && <span className="block t-caption font-normal text-ink-muted">{u.note}</span>}
                </td>
                <td className={TD}><span className="t-id font-normal">{u.code}</span></td>
                <td className={`${TD} text-right`}>{formatNumber(u.userCount)}</td>
                <td className={`${TD} text-right`}>{formatNumber(u.assetCount)}</td>
                <td className={TD}><Chip tone={u.isActive ? "success" : "danger"}>{u.isActive ? "Aktif" : "Nonaktif"}</Chip></td>
                <td className={TD}>
                  <span className="flex items-center gap-1">
                    <span className="t-uuid text-ink-muted" title={u.id}>{u.id.slice(0, 8)}…{u.id.slice(-4)}</span>
                    <CopyButton value={u.id} label={`Salin kode ${u.name}`} />
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="t-label border-t border-line-subtle px-4 py-3 text-ink-muted">
        Menampilkan <b className="text-ink">{units.length}</b> unit
      </div>
    </div>
  );
}
