import Link from "@/components/elements/Link";
import { notFound } from "next/navigation";
import { ButtonLink } from "@/components/elements/Button";
import { PageHeader } from "@/components/blocks/PageHeader";
import { AssetForm, type AssetOptions } from "@/components/sections/AssetForm";
import { api, ApiError, getUnits, requireCan, type Asset } from "@/lib/api";
import { assetFieldValues } from "@/lib/asset-fields";

export async function AssetEditScreen({ assetNumber }: { assetNumber: string }) {
  await requireCan("assets.update");
  const data = await api<{ asset: Asset }>(`/assets/${encodeURIComponent(assetNumber)}`).catch((e) => {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  });
  if (!data) notFound();
  const { asset } = data;
  const [units, options] = await Promise.all([
    getUnits(),
    // Suggestions come from the asset's own unit. /assets/options needs assets.create; fall back to none without it.
    api<AssetOptions>("/assets/options", { unitId: asset.unitId }).catch(() => ({ groups: [], departments: [], locations: [], employees: [], employeeDepartments: [], laptopModels: [] })),
  ]);
  const href = `/assets/${encodeURIComponent(asset.assetNumber)}`;

  return (
    <>
      <nav aria-label="Breadcrumb" className="t-label text-ink-muted">
        <Link href="/assets">Data aset</Link> / <Link href={href}>{asset.assetNumber}</Link> / Ubah data
      </nav>
      <PageHeader title="Ubah data aset" subtitle={asset.assetNumber} actions={<ButtonLink href={href}>Kembali ke aset</ButtonLink>} />
      <AssetForm
        units={units.filter((u) => u.id === asset.unitId)}
        defaultUnitId={asset.unitId}
        options={options}
        edit={{ assetNumber: asset.assetNumber, values: assetFieldValues(asset) }}
      />
    </>
  );
}
