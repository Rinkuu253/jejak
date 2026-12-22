import Link from "@/components/elements/Link";
import { ButtonLink } from "@/components/elements/Button";
import { PageHeader } from "@/components/blocks/PageHeader";
import { AssetForm, type AssetOptions } from "@/components/sections/AssetForm";
import { api, getUnits, requireCan, selectedUnit } from "@/lib/api";

export async function AssetNewScreen() {
  const [session, unitId, units] = await Promise.all([requireCan("assets.create"), selectedUnit(), getUnits()]);
  const options = await api<AssetOptions>("/assets/options", { unitId });
  const choices = session.unitId ? units.filter((u) => u.id === session.unitId) : units;
  const defaultUnitId = session.unitId ?? (unitId && choices.some((u) => u.id === unitId) ? unitId : session.homeUnitId);
  return (
    <>
      <nav aria-label="Breadcrumb" className="t-label text-ink-muted">
        <Link href="/assets">Data aset</Link> / Tambah aset
      </nav>
      <PageHeader
        title="Tambah aset"
        subtitle="Satu perangkat. Untuk banyak aset sekaligus, pakai impor dari Excel."
        actions={<ButtonLink href="/assets/import">Impor dari Excel</ButtonLink>}
      />
      <AssetForm units={choices} defaultUnitId={defaultUnitId} options={options} />
    </>
  );
}
