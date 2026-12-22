import { Button } from "@/components/elements/Button";
import { Card } from "@/components/elements/Card";
import { FormField } from "@/components/blocks/FormField";
import { StatusChip } from "@/components/blocks/StatusChip";
import { AssetSearchInput } from "@/components/sections/AssetSearchInput";
import { QrScanner } from "@/components/sections/QrScanner";
import type { Asset } from "@/lib/api";

/** Step 1: a plain GET form so the asset lookup is server-rendered. */
export function AssetPicker({ asset, query, notFound, type, from }: { asset: Asset | null; query?: string; notFound: boolean; type?: string; from?: string }) {
  return (
    <Card as="section" aria-labelledby="h-asset">
      <h2 id="h-asset" className="t-section m-0">1 · Pilih aset</h2>
      <form method="get" className="flex flex-wrap items-start gap-3">
        {type && <input type="hidden" name="type" value={type} />}
        {from && <input type="hidden" name="from" value={from} />}
        <FormField label="Aset" hint="Cari dari nomor aset, nomor seri, deskripsi, atau pemakai, lalu pilih dari daftar." className="flex-[1_1_280px]">
          <AssetSearchInput id="asset-picker-input" name="asset" defaultValue={query} />
        </FormField>
        {/* Lines the buttons up with the input, also when the field shows an error under it. */}
        <div className="flex gap-3 pt-[22px]">
          <Button type="submit" variant="secondary">Cari</Button>
          <QrScanner fillInputId="asset-picker-input" />
        </div>
      </form>
      {notFound && <p role="alert" className="m-0 rounded-md bg-danger-bg px-4 py-3 text-danger-fg">Aset &ldquo;{query}&rdquo; tidak ditemukan di unit ini.</p>}
      {asset && (
        <div className="flex flex-wrap items-center gap-4 rounded-md border border-line bg-page p-4">
          <div className="flex-[1_1_240px]">
            <span><span className="t-id">{asset.assetNumber}</span> · {asset.model ?? asset.description}</span>
            <span className="block t-caption text-ink-muted">No. seri {asset.serialNumber ?? "—"}</span>
          </div>
          <div className="flex-[1_1_180px]">
            <span>{asset.picName ? `${asset.picName}${asset.picDepartment ? ` · ${asset.picDepartment}` : ""}` : asset.status === "available" ? "Stok IT" : "—"}</span>
            <span className="block t-caption text-ink-muted">{asset.location ?? "—"}</span>
          </div>
          <StatusChip status={asset.status} />
        </div>
      )}
    </Card>
  );
}
