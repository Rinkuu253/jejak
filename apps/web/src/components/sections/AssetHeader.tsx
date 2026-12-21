import { ButtonLink } from "@/components/elements/Button";
import { Chip } from "@/components/elements/Chip";
import { Icon } from "@/components/elements/Icon";
import { StatusChip } from "@/components/blocks/StatusChip";
import type { Asset } from "@/lib/api";

const CRIT_TONE = { High: "danger", Medium: "warning", Low: "neutral" } as const;

export function AssetHeader({ asset, canRecord, canEdit }: { asset: Asset; canRecord: boolean; canEdit: boolean }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex items-center gap-4">
        <div className="flex size-[var(--thumb)] items-center justify-center rounded-lg border border-line bg-card text-ink-muted">
          <Icon name="laptop" size={30} strokeWidth={1.6} />
        </div>
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="t-id-title m-0">{asset.assetNumber}</h1>
            <StatusChip status={asset.status} />
            {asset.criticality && (
              <Chip tone={CRIT_TONE[asset.criticality as keyof typeof CRIT_TONE] ?? "neutral"}>Tingkat kritis: {asset.criticality}</Chip>
            )}
          </div>
          <span className="text-ink-muted">{[asset.description, asset.assetGroup, asset.model].filter(Boolean).join(" · ")}</span>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <ButtonLink href={`/api/assets/label?numbers=${encodeURIComponent(asset.assetNumber)}`} target="_blank" rel="noopener">
          <Icon name="scan" />
          Cetak label QR
        </ButtonLink>
        {canEdit && <ButtonLink href={`/assets/${encodeURIComponent(asset.assetNumber)}/edit`}>Ubah data</ButtonLink>}
        {canRecord && (
          <ButtonLink variant="primary" href={`/record?asset=${encodeURIComponent(asset.assetNumber)}`}>
            <Icon name="plus" />
            Catat perubahan
          </ButtonLink>
        )}
      </div>
    </header>
  );
}
