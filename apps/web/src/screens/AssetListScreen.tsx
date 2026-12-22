import Link from "next/link";
import { buttonClass, ButtonLink } from "@/components/elements/Button";
import { Icon } from "@/components/elements/Icon";
import { PageHeader } from "@/components/blocks/PageHeader";
import { Pagination } from "@/components/blocks/Pagination";
import { PillLink } from "@/components/blocks/PillLink";
import { AssetFilters } from "@/components/sections/AssetFilters";
import { AssetTable, NoAssets } from "@/components/sections/AssetTable";
import { api, requireSession, selectedUnit, type Asset } from "@/lib/api";

export interface AssetListParams { status?: string; q?: string; group?: string; department?: string; location?: string; model?: string; page?: string; pageSize?: string }

interface ListResponse {
  items: Asset[];
  total: number;
  counts: Record<string, number>;
  facets: { groups: string[]; departments: string[]; locations: string[] };
  page: number;
  pageSize: number;
}

const TABS = [
  ["", "Semua", "all"],
  ["in_use", "Dipakai", "in_use"],
  ["available", "Tersedia", "available"],
  ["repair", "Perbaikan", "repair"],
  ["lost", "Hilang", "lost"],
  ["disposed", "Dihapuskan", "disposed"],
] as const;

const href = (p: AssetListParams, patch: Partial<AssetListParams>) => {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...p, ...patch })) if (v) qs.set(k, v);
  return `/assets${qs.size ? `?${qs}` : ""}`;
};

export async function AssetListScreen({ params }: { params: AssetListParams }) {
  const [session, unitId] = await Promise.all([requireSession(), selectedUnit()]);
  const data = await api<ListResponse>("/assets", { unitId, ...params });
  const status = params.status ?? "";
  const can = (p: string) => session.permissions.includes(p);
  const filtered = !!(params.q || params.group || params.department || params.location || params.model || params.status);

  return (
    <>
      <PageHeader
        title="Data aset"
        subtitle="Kondisi terbaru setiap perangkat di unit ini"
        actions={
          <>
            {can("assets.create") && <ButtonLink href="/assets/import">Impor dari Excel</ButtonLink>}
            {can("assets.export") && <a href="/api/assets/export" download className={buttonClass({})}>Unduh Excel</a>}
            {data.items.length > 0 && (
              <a href={`/api/assets/label?numbers=${encodeURIComponent(data.items.map((a) => a.assetNumber).join(","))}`} target="_blank" rel="noopener" className={buttonClass({})}>
                Cetak label halaman ini
              </a>
            )}
            {can("assets.create") && (
              <ButtonLink variant="primary" href="/assets/new"><Icon name="plus" />Tambah aset</ButtonLink>
            )}
          </>
        }
      />
      <div role="group" aria-label="Saring status" className="flex flex-wrap gap-2">
        {TABS.filter(([key, , c]) => key !== "disposed" || (data.counts[c] ?? 0) > 0).map(([key, label, c]) => (
          <PillLink key={key} href={href(params, { status: key, page: undefined })} label={label} count={data.counts[c] ?? 0} pressed={status === key} />
        ))}
      </div>
      <AssetFilters key={JSON.stringify(params)} values={params} facets={data.facets} />
      {params.model && (
        <p className="t-label m-0 text-ink-muted">
          Disaring per tipe laptop{data.items[0]?.model ? `: ${data.items[0].model}` : ""}. <Link href={href(params, { model: undefined, page: undefined })}>Tampilkan semua aset</Link>
        </p>
      )}
      <AssetTable
        rows={data.items}
        empty={<NoAssets filtered={filtered} canImport={can("assets.create")} />}
        footer={
          data.total > 0 && (
            <Pagination page={data.page} pageSize={data.pageSize} total={data.total} noun="aset" href={(page) => href(params, { page: String(page) })} />
          )
        }
      />
    </>
  );
}
