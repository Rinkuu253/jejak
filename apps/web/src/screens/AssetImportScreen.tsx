import Link from "@/components/elements/Link";
import { PageHeader } from "@/components/blocks/PageHeader";
import { AssetImportForm } from "@/components/sections/AssetImportForm";
import { getUnits, requireCan, selectedUnit } from "@/lib/api";

export async function AssetImportScreen() {
  const [session, unitId, units] = await Promise.all([requireCan("assets.create"), selectedUnit(), getUnits()]);
  const unit = units.find((u) => u.id === (session.unitId ?? unitId)) ?? units.find((u) => u.id === session.homeUnitId);
  return (
    <>
      <nav aria-label="Breadcrumb" className="t-label text-ink-muted">
        <Link href="/assets">Data aset</Link> / Impor dari Excel
      </nav>
      <PageHeader title="Impor dari Excel" subtitle="Tambah aset baru atau perbarui data master aset sekaligus dari satu file." />
      <AssetImportForm unitName={unit?.name ?? "unit kamu"} canExport={session.permissions.includes("assets.export")} />
    </>
  );
}
