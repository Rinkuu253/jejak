import Link from "@/components/elements/Link";
import type { ReactNode } from "react";
import { EmptyState } from "@/components/blocks/EmptyState";
import { PageHeader } from "@/components/blocks/PageHeader";
import { Pagination } from "@/components/blocks/Pagination";
import { RevealKey } from "@/components/blocks/RevealKey";
import { TabLink } from "@/components/blocks/TabLink";
import { Chip } from "@/components/elements/Chip";
import { TD, TH } from "@/components/sections/AssetTable";
import { FilterForm } from "@/components/sections/FilterForm";
import { api, requireCan, selectedUnit, type BitlockerRow, type BitlockerViewRow, type Page } from "@/lib/api";
import { formatDate, formatDateTime } from "@/lib/format";

export interface BitlockerParams { tab?: string; q?: string; page?: string; pageSize?: string }

const Sub = ({ children }: { children: ReactNode }) => <span className="block t-caption text-ink-muted">{children}</span>;

export async function BitlockerScreen({ params }: { params: BitlockerParams }) {
  await requireCan("bitlocker.view");
  const page = Math.max(1, Number(params.page) || 1);
  const pageSize = [10, 25, 50].includes(Number(params.pageSize)) ? Number(params.pageSize) : 10;
  const log = params.tab === "log";
  const query = { unitId: await selectedUnit(), q: params.q, page, pageSize };
  const keys = log ? null : await api<Page<BitlockerRow>>("/bitlocker", query);
  const views = log ? await api<Page<BitlockerViewRow>>("/bitlocker/views", query) : null;
  const total = (keys ?? views)!.total;

  const href = (p: number) => {
    const qs = new URLSearchParams();
    if (log) qs.set("tab", "log");
    if (params.q) qs.set("q", params.q);
    if (params.pageSize) qs.set("pageSize", params.pageSize);
    if (p > 1) qs.set("page", String(p));
    return `/bitlocker${qs.size ? `?${qs}` : ""}`;
  };

  return (
    <>
      <PageHeader title="BitLocker database" subtitle="Recovery key laptop dari alat PM. Key baru muncul setelah kamu klik Lihat key, dan setiap pembukaan dicatat." />
      <div role="tablist" aria-label="Bagian BitLocker database" className="flex flex-wrap gap-1 border-b border-line">
        <TabLink href="/bitlocker" label="Recovery key" selected={!log} />
        <TabLink href="/bitlocker?tab=log" label="Riwayat dibuka" selected={log} />
      </div>
      <FilterForm
        basePath="/bitlocker"
        fields={[{ kind: "search", name: "q", label: "Cari", placeholder: "Nomor aset, nama komputer, pemakai, atau ID key di layar laptop yang terkunci…", flex: "flex-[1_1_320px]" }]}
        values={{ q: params.q }}
        hidden={{ ...(log && { tab: "log" }), ...(params.pageSize && { pageSize: params.pageSize }) }}
      />
      {total === 0 ? (
        params.q ? (
          <EmptyState title={log ? "Tidak ada catatan yang cocok" : "Tidak ada recovery key yang cocok"}>Coba nomor aset, nama komputer, atau 8 karakter pertama ID key.</EmptyState>
        ) : log ? (
          <EmptyState title="Belum ada key yang dibuka">Setiap kali seseorang klik Lihat key, nama dan waktunya muncul di sini.</EmptyState>
        ) : (
          <EmptyState title="Belum ada recovery key">Key masuk sendiri saat hasil alat PM diunggah. Alatnya harus dijalankan sebagai administrator.</EmptyState>
        )
      ) : (
        <div className="overflow-hidden rounded-lg border border-line bg-card">
          <div className="overflow-x-auto">
            {keys && <KeyTable items={keys.items} />}
            {views && <ViewTable items={views.items} />}
          </div>
          <Pagination page={page} pageSize={pageSize} total={total} noun={log ? "catatan" : "recovery key"} href={href} />
        </div>
      )}
    </>
  );
}

const TABLE = "w-full min-w-[960px] border-collapse text-[14px] leading-5 text-ink";
const Head = ({ labels }: { labels: string[] }) => (
  <thead><tr>{labels.map((h) => <th key={h} scope="col" className={TH}>{h}</th>)}</tr></thead>
);
const assetHref = (number: string) => `/assets/${encodeURIComponent(number)}?tab=spec`;

function KeyTable({ items }: { items: BitlockerRow[] }) {
  return (
    <table className={TABLE}>
      <Head labels={["Aset", "Komputer", "Drive & ID key", "Recovery key", "Terakhir dibuka", "Terakhir terbaca"]} />
      <tbody>
        {items.map((r) => (
          <tr key={r.id} className="group">
            <td className={TD}>
              <Link href={assetHref(r.assetNumber)} className="t-id whitespace-nowrap">{r.assetNumber}</Link>
              <Sub>{r.description}</Sub>
            </td>
            <td className={TD}><span className="whitespace-nowrap">{r.hostname ?? "—"}</span><Sub>{r.picName}</Sub></td>
            <td className={TD}>
              <span className="flex items-center gap-2 whitespace-nowrap">{r.drive}{!r.isCurrent && <Chip>Key lama</Chip>}</span>
              <span className="t-uuid whitespace-nowrap text-ink-muted">{r.keyId ?? "ID tidak terbaca"}</span>
            </td>
            <td className={TD}><RevealKey id={r.id} label={`${r.assetNumber} drive ${r.drive}`} /></td>
            <td className={TD}>
              {r.lastViewedAt ? (
                <><span className="whitespace-nowrap">{formatDateTime(r.lastViewedAt)}</span><Sub>{r.lastViewedBy}</Sub></>
              ) : (
                <span className="whitespace-nowrap text-ink-muted">Belum pernah</span>
              )}
            </td>
            <td className={`${TD} whitespace-nowrap`}>{formatDate(r.lastSeenAt)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ViewTable({ items }: { items: BitlockerViewRow[] }) {
  return (
    <table className={TABLE}>
      <Head labels={["Waktu", "Dibuka oleh", "Aset", "Komputer", "Drive & ID key"]} />
      <tbody>
        {items.map((r) => (
          <tr key={r.id} className="group">
            <td className={`${TD} whitespace-nowrap`}>{formatDateTime(r.viewedAt)}</td>
            <td className={TD}>{r.viewedBy ?? "—"}</td>
            <td className={TD}><Link href={assetHref(r.assetNumber)} className="t-id whitespace-nowrap">{r.assetNumber}</Link></td>
            <td className={`${TD} whitespace-nowrap`}>{r.hostname ?? "—"}</td>
            <td className={TD}>
              <span className="block whitespace-nowrap">{r.drive}</span>
              <span className="t-uuid whitespace-nowrap text-ink-muted">{r.keyId ?? "ID tidak terbaca"}</span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
