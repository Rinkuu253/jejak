import Link from "next/link";
import type { ReactNode } from "react";
import { EmptyState } from "@/components/blocks/EmptyState";
import { PageHeader } from "@/components/blocks/PageHeader";
import { Pagination } from "@/components/blocks/Pagination";
import { RevealKey } from "@/components/blocks/RevealKey";
import { Chip } from "@/components/elements/Chip";
import { TD, TH } from "@/components/sections/AssetTable";
import { FilterForm } from "@/components/sections/FilterForm";
import { api, requireCan, selectedUnit, type BitlockerRow, type Page } from "@/lib/api";
import { formatDate } from "@/lib/format";

export interface BitlockerParams { q?: string; page?: string; pageSize?: string }

const Sub = ({ children }: { children: ReactNode }) => <span className="block t-caption text-ink-muted">{children}</span>;

export async function BitlockerScreen({ params }: { params: BitlockerParams }) {
  await requireCan("bitlocker.view");
  const page = Math.max(1, Number(params.page) || 1);
  const pageSize = [10, 25, 50].includes(Number(params.pageSize)) ? Number(params.pageSize) : 10;
  const { items, total } = await api<Page<BitlockerRow>>("/bitlocker", { unitId: await selectedUnit(), q: params.q, page, pageSize });

  const href = (p: number) => {
    const qs = new URLSearchParams();
    if (params.q) qs.set("q", params.q);
    if (params.pageSize) qs.set("pageSize", params.pageSize);
    if (p > 1) qs.set("page", String(p));
    return `/bitlocker${qs.size ? `?${qs}` : ""}`;
  };

  return (
    <>
      <PageHeader title="BitLocker database" subtitle="Recovery key laptop dari alat PM. Key baru muncul setelah kamu klik Lihat key." />
      <FilterForm
        basePath="/bitlocker"
        fields={[{ kind: "search", name: "q", label: "Cari", placeholder: "Nomor aset, nama komputer, pemakai, atau ID key di layar laptop yang terkunci…", flex: "flex-[1_1_320px]" }]}
        values={{ q: params.q }}
        hidden={params.pageSize ? { pageSize: params.pageSize } : undefined}
      />
      {total === 0 ? (
        params.q ? (
          <EmptyState title="Tidak ada recovery key yang cocok">Coba nomor aset, nama komputer, atau 8 karakter pertama ID key.</EmptyState>
        ) : (
          <EmptyState title="Belum ada recovery key">Key masuk sendiri saat hasil alat PM diunggah. Alatnya harus dijalankan sebagai administrator.</EmptyState>
        )
      ) : (
        <div className="overflow-hidden rounded-lg border border-line bg-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] border-collapse text-[14px] leading-5 text-ink">
              <thead>
                <tr>{["Aset", "Komputer", "Drive & ID key", "Recovery key", "Terakhir terbaca"].map((h) => <th key={h} scope="col" className={TH}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {items.map((r) => (
                  <tr key={r.id} className="group">
                    <td className={TD}>
                      <Link href={`/assets/${encodeURIComponent(r.assetNumber)}?tab=spec`} className="t-id whitespace-nowrap">{r.assetNumber}</Link>
                      <Sub>{r.description}</Sub>
                    </td>
                    <td className={TD}><span className="whitespace-nowrap">{r.hostname ?? "—"}</span><Sub>{r.picName}</Sub></td>
                    <td className={TD}>
                      <span className="flex items-center gap-2 whitespace-nowrap">{r.drive}{!r.isCurrent && <Chip>Key lama</Chip>}</span>
                      <span className="t-uuid whitespace-nowrap text-ink-muted">{r.keyId ?? "ID tidak terbaca"}</span>
                    </td>
                    <td className={TD}><RevealKey id={r.id} label={`${r.assetNumber} drive ${r.drive}`} /></td>
                    <td className={`${TD} whitespace-nowrap`}>{formatDate(r.lastSeenAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pageSize={pageSize} total={total} noun="recovery key" href={href} />
        </div>
      )}
    </>
  );
}
