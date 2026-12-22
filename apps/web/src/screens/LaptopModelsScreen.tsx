import Link from "@/components/elements/Link";
import { EmptyState } from "@/components/blocks/EmptyState";
import { PageHeader } from "@/components/blocks/PageHeader";
import { ButtonLink } from "@/components/elements/Button";
import { Icon } from "@/components/elements/Icon";
import { TD, TH } from "@/components/sections/AssetTable";
import { FilterForm } from "@/components/sections/FilterForm";
import { api, requireCan, selectedUnit, type LaptopModel } from "@/lib/api";
import { formatNumber } from "@/lib/format";

export async function LaptopModelsScreen({ params }: { params: { q?: string } }) {
  const session = await requireCan("models.view");
  const can = (p: string) => session.permissions.includes(p);
  const models = await api<LaptopModel[]>("/laptop-models", { unitId: await selectedUnit(), q: params.q });
  const sum = models.reduce((n, m) => n + m.total, 0);
  const NUM = `${TD} text-right`;

  return (
    <>
      <PageHeader
        title="Merek & tipe laptop"
        subtitle="Jumlah dihitung dari data aset, tanpa yang hilang atau dihapuskan."
        actions={!session.unitId && can("models.create") && <ButtonLink variant="primary" href="/laptop-models/new"><Icon name="plus" />Tambah tipe</ButtonLink>}
      />
      <FilterForm basePath="/laptop-models" fields={[{ kind: "search", name: "q", label: "Cari", placeholder: "Merek atau tipe…", flex: "flex-[1_1_320px]" }]} values={{ q: params.q }} />
      {models.length === 0 ? (
        params.q ? (
          <EmptyState title="Tidak ada tipe yang cocok">Coba merek atau sebagian nama tipenya.</EmptyState>
        ) : (
          <EmptyState title="Belum ada tipe laptop">Tipe masuk sendiri dari alat PM dan data aset, atau tambah sendiri.</EmptyState>
        )
      ) : (
        <div className="overflow-hidden rounded-lg border border-line bg-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-[14px] leading-5 text-ink">
              <thead>
                <tr>
                  <th scope="col" className={TH}>Merek</th>
                  <th scope="col" className={TH}>Tipe</th>
                  {["Jumlah", "Dipakai", "Tersedia", "Perbaikan"].map((h) => <th key={h} scope="col" className={`${TH} text-right`}>{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {models.map((m) => (
                  <tr key={m.id} className="group">
                    <td className={TD}>{m.brand}</td>
                    <td className={TD}>
                      <Link href={`/laptop-models/${m.id}`} className="t-strong">{m.name}</Link>
                      {m.note && <span className="block t-caption text-ink-muted">{m.note}</span>}
                    </td>
                    <td className={NUM}>
                      {m.total > 0 && can("assets.view") ? (
                        <Link href={`/assets?model=${m.id}`} className="t-strong" aria-label={`Lihat ${m.total} aset ${m.brand} ${m.name}`}>{formatNumber(m.total)}</Link>
                      ) : formatNumber(m.total)}
                    </td>
                    <td className={NUM}>{formatNumber(m.inUse)}</td>
                    <td className={NUM}>{formatNumber(m.available)}</td>
                    <td className={NUM}>{formatNumber(m.repair)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="t-label border-t border-line-subtle px-4 py-3 text-ink-muted">
            <b className="text-ink">{formatNumber(models.length)}</b> tipe · <b className="text-ink">{formatNumber(sum)}</b> laptop
          </div>
        </div>
      )}
    </>
  );
}
