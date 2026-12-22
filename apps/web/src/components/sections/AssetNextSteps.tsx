import { ScrollTop } from "@/components/blocks/ScrollTop";
import { ButtonLink, buttonClass } from "@/components/elements/Button";
import { Icon } from "@/components/elements/Icon";
import type { Asset, AssetDocument } from "@/lib/api";
import { withFrom } from "@/lib/back";
import { EVENT_META, type EventType } from "@/lib/labels";

/** Top of the asset page: confirms what was just saved, and the papers still to print, sign and scan. */
export function AssetNextSteps({ asset, saved, documents, canUpload }: { asset: Asset; saved?: string; documents: AssetDocument[]; canUpload: boolean }) {
  const base = `/assets/${encodeURIComponent(asset.assetNumber)}`;
  const waiting = documents.filter((d) => d.status === "waiting_signature" && !d.isLegacy);
  const event = saved && saved in EVENT_META ? (saved as EventType) : null;
  if (!event && waiting.length === 0) return null;
  return (
    <div className="flex flex-col gap-3">
      {event && (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-lg bg-success-bg px-5 py-3 text-success-fg">
          <ScrollTop />
          <Icon name="check" size={18} strokeWidth={2.5} />
          <span className="flex-[1_1_260px]">
            {event === "register" ? "Aset baru tersimpan. Berikutnya, cetak dan tempel label QR-nya." : `${EVENT_META[event].label} tersimpan di riwayat.`}
          </span>
          {event === "register" && (
            <a href={`/api/assets/label?numbers=${encodeURIComponent(asset.assetNumber)}`} target="_blank" rel="noopener" className={buttonClass({})}>Cetak label QR</a>
          )}
          <ButtonLink variant="ghost" href={event === "register" ? "/assets/new" : "/record"}>
            {event === "register" ? "Tambah aset lain" : "Catat aset lain"}
          </ButtonLink>
        </div>
      )}
      {waiting.length > 0 && (
        <section aria-labelledby="h-papers" className="flex flex-col gap-3 rounded-lg border border-line bg-card px-5 py-4">
          <h2 id="h-papers" className="t-section m-0">Dokumen yang belum selesai</h2>
          <p className="t-label m-0 text-ink-muted">Cetak, minta tanda tangan, lalu upload scan atau fotonya.</p>
          {waiting.map((d) => (
            <div key={d.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-line-subtle pt-3">
              <span>
                {d.typeLabel}
                <span className="block t-id text-[13px] text-ink-muted">{d.docNumber}</span>
              </span>
              <span className="flex flex-wrap gap-2">
                <a href={`/api/documents/${d.id}/pdf`} target="_blank" rel="noopener noreferrer" className={buttonClass({})}><Icon name="file" />Cetak</a>
                {canUpload && <ButtonLink variant="primary" href={withFrom(`/documents/${d.id}/scan`, base)}><Icon name="upload" />Upload scan</ButtonLink>}
              </span>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
