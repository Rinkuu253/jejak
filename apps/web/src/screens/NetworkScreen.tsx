import Link from "@/components/elements/Link";
import type { ReactNode } from "react";
import { CopyButton } from "@/components/blocks/CopyButton";
import { EmptyState } from "@/components/blocks/EmptyState";
import { PageHeader } from "@/components/blocks/PageHeader";
import { Pagination } from "@/components/blocks/Pagination";
import { ButtonLink } from "@/components/elements/Button";
import { Chip } from "@/components/elements/Chip";
import { Icon } from "@/components/elements/Icon";
import { TD, TH } from "@/components/sections/AssetTable";
import { FilterForm } from "@/components/sections/FilterForm";
import { api, requireWith, selectedUnit, type MacRow, type Page } from "@/lib/api";
import { formatDate } from "@/lib/format";

export interface NetworkParams { q?: string; page?: string; pageSize?: string }

const Sub = ({ children }: { children: ReactNode }) => <span className="block t-caption text-ink-muted">{children}</span>;

export async function NetworkScreen({ params }: { params: NetworkParams }) {
  const page = Math.max(1, Number(params.page) || 1);
  const pageSize = [10, 25, 50].includes(Number(params.pageSize)) ? Number(params.pageSize) : 10;
  const [session, { items, total }] = await requireWith("network.view", async () =>
    api<Page<MacRow>>("/network", { unitId: await selectedUnit(), q: params.q, page, pageSize }),
  );
  const can = (p: string) => session.permissions.includes(p);
  const canOpen = can("network.update") || can("network.delete");

  const href = (p: number) => {
    const qs = new URLSearchParams();
    if (params.q) qs.set("q", params.q);
    if (params.pageSize) qs.set("pageSize", params.pageSize);
    if (p > 1) qs.set("page", String(p));
    return `/network${qs.size ? `?${qs}` : ""}`;
  };
  const add = can("network.create") && <ButtonLink variant="primary" href="/network/new"><Icon name="plus" />Tambah MAC</ButtonLink>;

  return (
    <>
      <PageHeader title="Daftar MAC" subtitle="MAC address per hostname. Terisi dari alat PM, dan bisa ditambah sendiri." actions={add} />
      <FilterForm
        basePath="/network"
        fields={[{ kind: "search", name: "q", label: "Cari", placeholder: "Hostname, MAC, IP, nomor aset, atau pemakai…", flex: "flex-[1_1_320px]" }]}
        values={{ q: params.q }}
        hidden={params.pageSize ? { pageSize: params.pageSize } : undefined}
      />
      {total === 0 ? (
        params.q ? (
          <EmptyState title="Tidak ada MAC yang cocok">Coba hostname, IP, atau sebagian MAC, mis. 3C-52.</EmptyState>
        ) : (
          <EmptyState title="Belum ada MAC address">MAC masuk sendiri saat hasil alat PM diunggah.</EmptyState>
        )
      ) : (
        <div className="overflow-hidden rounded-lg border border-line bg-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] border-collapse text-[14px] leading-5 text-ink">
              <thead>
                <tr>{["Hostname", "MAC address", "Kartu jaringan", "IP terakhir", "Pemakai", "Sumber", ...(canOpen ? [""] : [])].map((h) => <th key={h} scope="col" className={TH}>{h || <span className="sr-only">Aksi</span>}</th>)}</tr>
              </thead>
              <tbody>
                {items.map((r) => {
                  const host = r.hostname ?? r.assetNumber ?? "—";
                  return (
                    <tr key={r.id} className="group">
                      <td className={TD}>
                        <span className="t-strong whitespace-nowrap">{host}</span>
                        <Sub>{r.assetNumber ? <Link href={`/assets/${encodeURIComponent(r.assetNumber)}?tab=spec`}>{r.assetNumber}</Link> : "Belum jadi aset"}</Sub>
                      </td>
                      <td className={TD}>
                        <span className="-my-2.5 flex items-center gap-1">
                          <span className="t-id font-normal whitespace-nowrap">{r.mac}</span>
                          <CopyButton value={r.mac} label={`Salin MAC ${host}`} />
                          {r.isRandom && <Chip tone="warning">Acak</Chip>}
                        </span>
                        {r.activeMac && <Sub>Dipakai saat dicek: {r.activeMac} (acak)</Sub>}
                      </td>
                      <td className={TD}>{r.adapter ?? "—"}{r.note && <Sub>{r.note}</Sub>}</td>
                      <td className={`${TD} whitespace-nowrap`}>{r.lastIp ?? "—"}</td>
                      <td className={TD}>{r.picName ?? "—"}</td>
                      <td className={`${TD} whitespace-nowrap`}>
                        {r.source === "pm" ? "Alat PM" : "Manual"}
                        {r.lastSeenAt && <Sub>Dicek {formatDate(r.lastSeenAt)}</Sub>}
                      </td>
                      {canOpen && <td className={TD}><Link href={`/network/${r.id}`} aria-label={`Ubah MAC ${r.mac}`}>Ubah</Link></td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pageSize={pageSize} total={total} noun="MAC" href={href} />
        </div>
      )}
    </>
  );
}
