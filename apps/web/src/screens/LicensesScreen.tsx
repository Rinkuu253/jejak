import Link from "@/components/elements/Link";
import { EmptyState } from "@/components/blocks/EmptyState";
import { LicenseExpiry, LicenseLeft } from "@/components/blocks/LicenseStatus";
import { PageHeader } from "@/components/blocks/PageHeader";
import { Pagination } from "@/components/blocks/Pagination";
import { ButtonLink } from "@/components/elements/Button";
import { Chip } from "@/components/elements/Chip";
import { Icon } from "@/components/elements/Icon";
import { TD, TH } from "@/components/sections/AssetTable";
import { FilterForm } from "@/components/sections/FilterForm";
import { api, requireWith, selectedUnit, type LicenseRow, type Page } from "@/lib/api";
import { formatNumber } from "@/lib/format";
import { LICENSE_TARGET_LABEL } from "@/lib/labels";

export interface LicensesParams { q?: string; category?: string; state?: string; page?: string; pageSize?: string }

export async function LicensesScreen({ params }: { params: LicensesParams }) {
  const page = Math.max(1, Number(params.page) || 1);
  const pageSize = [10, 25, 50].includes(Number(params.pageSize)) ? Number(params.pageSize) : 10;
  const { q, category, state } = params;
  const [session, { items, total }] = await requireWith("licenses.view", async () =>
    api<Page<LicenseRow>>("/licenses", { unitId: await selectedUnit(), q, category, state, page, pageSize }),
  );
  const canCreate = session.permissions.includes("licenses.create");

  const href = (p: number) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries({ q, category, state, pageSize: params.pageSize })) if (v) qs.set(k, v);
    if (p > 1) qs.set("page", String(p));
    return `/licenses${qs.size ? `?${qs}` : ""}`;
  };

  return (
    <>
      <PageHeader
        title="Lisensi"
        subtitle="Software dan email berbayar: berapa yang dibeli, siapa yang pakai, dan kapan habis."
        actions={canCreate && <ButtonLink variant="primary" href="/licenses/new"><Icon name="plus" />Tambah lisensi</ButtonLink>}
      />
      <FilterForm
        basePath="/licenses"
        fields={[
          { kind: "search", name: "q", label: "Cari", placeholder: "Nama, vendor, atau no. kontrak…", flex: "flex-[1_1_320px]" },
          { kind: "select", name: "category", label: "Jenis", all: "Semua jenis", options: [{ value: "software", label: "Software" }, { value: "email", label: "Email" }], flex: "flex-[0_1_180px]" },
          {
            kind: "select",
            name: "state",
            label: "Kondisi",
            all: "Semua kondisi",
            options: [
              { value: "expiring", label: "Habis dalam 60 hari" },
              { value: "expired", label: "Sudah habis" },
              { value: "over", label: "Kelebihan pakai" },
              { value: "available", label: "Masih ada sisa" },
              { value: "release", label: "Perlu ditarik" },
            ],
            flex: "flex-[0_1_220px]",
          },
        ]}
        values={{ q, category, state }}
        hidden={params.pageSize ? { pageSize: params.pageSize } : undefined}
      />
      {total === 0 ? (
        q || category || state ? (
          <EmptyState title="Tidak ada lisensi yang cocok">Coba kata lain atau longgarkan filternya.</EmptyState>
        ) : (
          <EmptyState title="Belum ada lisensi">{canCreate ? "Mulai dengan Tambah lisensi." : "Lisensi yang dicatat akan muncul di sini."}</EmptyState>
        )
      ) : (
        <div className="overflow-hidden rounded-lg border border-line bg-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] border-collapse text-[14px] leading-5 text-ink">
              <thead>
                <tr>{["Lisensi", "Dipasang ke", "Unit", "Dibeli", "Terpakai", "Sisa", "Habis"].map((h) => <th key={h} scope="col" className={TH}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {items.map((r) => (
                  <tr key={r.id} className="group">
                    <td className={TD}>
                      <Link href={`/licenses/${r.id}`} className="t-strong">{r.name}</Link>
                      {r.vendor && <span className="block t-caption text-ink-muted">{r.vendor}</span>}
                    </td>
                    <td className={`${TD} whitespace-nowrap`}>{LICENSE_TARGET_LABEL[r.target]}</td>
                    <td className={`${TD} whitespace-nowrap`}>{r.unitCode}</td>
                    <td className={TD}>{formatNumber(r.seats)}</td>
                    <td className={TD}>
                      <span className="inline-flex flex-wrap items-center gap-2">
                        {formatNumber(r.used)}
                        {r.toRelease > 0 && <Chip tone="warning">{formatNumber(r.toRelease)} perlu ditarik</Chip>}
                      </span>
                    </td>
                    <td className={TD}><LicenseLeft license={r} /></td>
                    <td className={TD}><LicenseExpiry license={r} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} pageSize={pageSize} total={total} noun="lisensi" href={href} />
        </div>
      )}
    </>
  );
}
