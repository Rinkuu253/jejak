import Link from "@/components/elements/Link";
import { Card } from "@/components/elements/Card";
import { Chip } from "@/components/elements/Chip";
import { CopyButton } from "@/components/blocks/CopyButton";
import { DefinitionItem } from "@/components/blocks/DefinitionItem";
import { EmptyState } from "@/components/blocks/EmptyState";
import { TabLink } from "@/components/blocks/TabLink";
import { TimelineItem } from "@/components/blocks/TimelineItem";
import { TD, TH } from "@/components/sections/AssetTable";
import type { Asset, AssetDocument, AssetEvent, AuditEntry, FileRecord, PmEntry, Unit } from "@/lib/api";
import { deviceGroups } from "@/lib/device-info";
import { formatDate, formatDateTime } from "@/lib/format";
import { AUDIT_RESULT_META, DOC_STATUS_META, EVENT_META, FILE_KIND_LABEL, PM_STATUS_META, SPEC_LABEL } from "@/lib/labels";

export const TAB_KEYS = ["history", "spec", "audit", "pm", "docs", "system"] as const;
export type TabKey = (typeof TAB_KEYS)[number];
const LABELS: Record<TabKey, string> = { history: "Riwayat", spec: "Spesifikasi", audit: "Audit", pm: "Maintenance", docs: "Dokumen", system: "Info sistem" };

interface Props {
  asset: Asset;
  unit: Unit | null;
  events: AssetEvent[];
  documents: AssetDocument[];
  files: FileRecord[];
  audits: AuditEntry[];
  maintenance: PmEntry[];
  tab: TabKey;
  canDocs: boolean;
  canBitlocker: boolean;
}

const PAD = "flex flex-col gap-3.5 px-6 py-5";

export function AssetTabs({ asset, unit, events, documents, files, audits, maintenance, tab, canDocs, canBitlocker }: Props) {
  const base = `/assets/${encodeURIComponent(asset.assetNumber)}`;
  const tabs = TAB_KEYS.filter((k) => k !== "docs" || canDocs);
  return (
    <Card as="section" flush aria-label="Informasi aset">
      <div role="tablist" aria-label="Bagian detail aset" className="flex flex-wrap gap-1 border-b border-line px-3">
        {tabs.map((k) => (
          <TabLink key={k} href={k === "history" ? base : `${base}?tab=${k}`} label={LABELS[k]} selected={k === tab} />
        ))}
      </div>
      {tab === "history" && <History events={events} />}
      {tab === "spec" && <Spec asset={asset} canBitlocker={canBitlocker} />}
      {tab === "audit" && <Audits audits={audits} />}
      {tab === "pm" && <Maintenance rows={maintenance} />}
      {tab === "docs" && canDocs && <Documents documents={documents} files={files} />}
      {tab === "system" && <SystemInfo asset={asset} unit={unit} />}
    </Card>
  );
}

function History({ events }: { events: AssetEvent[] }) {
  return (
    <div className="flex flex-col gap-1 px-6 py-5">
      <p className="m-0 mb-3 text-ink-muted">
        Semua yang pernah terjadi pada aset ini, terbaru di atas. Catatan riwayat tidak bisa diubah; kalau ada yang salah, buat catatan koreksi.
      </p>
      <ol className="m-0 flex list-none flex-col p-0">
        {events.map((e) => (
          <TimelineItem
            key={e.id}
            tone={EVENT_META[e.type].tone}
            title={EVENT_META[e.type].label}
            when={formatDateTime(e.occurredAt)}
            meta={[
              e.meta,
              e.docStatus === "waiting" && "dokumen menunggu tanda tangan",
              e.docStatus === "complete" && "berita acara lengkap",
              e.createdByName && `dicatat oleh ${e.createdByName}`,
            ].filter(Boolean).join(" · ")}
          >
            {e.summary}
          </TimelineItem>
        ))}
      </ol>
    </div>
  );
}

function Spec({ asset, canBitlocker }: { asset: Asset; canBitlocker: boolean }) {
  const master = Object.entries(asset.spec).filter(([, v]) => v);
  // Some reports leave the BIOS serial and host name out of the device data; the asset has its own copy.
  const hasDevice = Object.keys(asset.deviceInfo).some((k) => k !== "checked_at");
  const device = hasDevice ? deviceGroups({ bios_serial: asset.biosSerial, computer_name: asset.hostname, ...asset.deviceInfo }) : [];
  const checkedAt = typeof asset.deviceInfo.checked_at === "string" ? asset.deviceInfo.checked_at : null;
  const encrypted = Object.keys(asset.deviceInfo).some((k) => /^bitlocker_\d+$/.test(k));
  const grid = "m-0 grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-x-6 gap-y-3.5";
  if (master.length === 0 && device.length === 0) {
    return <div className={PAD}><EmptyState title="Belum ada spesifikasi">Spesifikasi terisi dari data master atau dari pengecekan perangkat saat maintenance.</EmptyState></div>;
  }
  return (
    <div className={PAD}>
      {master.length > 0 && (
        <>
          <h3 className="t-section m-0">Dari data master aset</h3>
          <dl className={grid}>
            {master.map(([k, v]) => <DefinitionItem key={k} label={SPEC_LABEL[k] ?? k}>{v}</DefinitionItem>)}
            {!hasDevice && asset.hostname && <DefinitionItem label="Nama komputer">{asset.hostname}</DefinitionItem>}
          </dl>
        </>
      )}
      {device.length > 0 && (
        <>
          <div className="flex gap-3 rounded-md bg-page px-4 py-3 text-ink-muted">
            Data di bawah diambil dari pengecekan perangkat saat maintenance{checkedAt ? ` · ${formatDate(checkedAt)}` : ""}.
          </div>
          {device.map((g) => (
            <section key={g.title} className="flex flex-col gap-3 border-b border-line-subtle pb-5 last:border-b-0 last:pb-0">
              <h3 className="t-section m-0">{g.title}</h3>
              <dl className={grid}>
                {g.fields.map((f) => (
                  <DefinitionItem key={f.key} label={f.label}>
                    {f.lines.map((line, i) => <span key={i} className="block break-words">{line}</span>)}
                  </DefinitionItem>
                ))}
              </dl>
              {g.title === "Keamanan" && encrypted && canBitlocker && (
                <Link href={`/bitlocker?q=${encodeURIComponent(asset.assetNumber)}`} className="t-label self-start">Buka recovery key di BitLocker database</Link>
              )}
            </section>
          ))}
        </>
      )}
    </div>
  );
}

function Audits({ audits }: { audits: AuditEntry[] }) {
  if (audits.length === 0) return <div className={PAD}><EmptyState title="Belum pernah diaudit">Hasil audit fisik dari aplikasi mobile akan muncul di sini.</EmptyState></div>;
  return (
    <div className={PAD}>
      <span className="text-ink-muted">Hasil audit fisik dari aplikasi mobile.</span>
      <div className="overflow-x-auto rounded-lg border border-line">
        <table className="w-full min-w-[560px] border-collapse">
          <thead><tr>{["Audit", "Tanggal", "Hasil", "Oleh"].map((h) => <th key={h} scope="col" className={TH}>{h}</th>)}</tr></thead>
          <tbody>
            {audits.map((a) => (
              <tr key={a.id} className="group">
                <td className={TD}>{a.title}</td>
                <td className={TD}>{a.at ? formatDateTime(a.at) : "—"}</td>
                <td className={TD}>
                  <Chip tone={AUDIT_RESULT_META[a.result]?.tone ?? "neutral"}>{AUDIT_RESULT_META[a.result]?.label ?? a.result}</Chip>
                  {a.note && <span className="block t-caption text-ink-muted">{a.note}</span>}
                </td>
                <td className={TD}>{a.scannedByName ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Maintenance({ rows }: { rows: PmEntry[] }) {
  if (rows.length === 0) return <div className={PAD}><EmptyState title="Belum ada jadwal maintenance">Jadwal muncul setelah kampanye maintenance dibuat untuk unit ini.</EmptyState></div>;
  return (
    <div className={PAD}>
      {rows.map((m) => {
        const done = m.status === "done";
        return (
          <div key={m.id} className={`flex flex-wrap justify-between gap-3 rounded-md px-4 py-3.5 ${done ? "border border-line" : "border border-dashed border-line-control text-ink-muted"}`}>
            <span>
              <b className="text-ink">{m.campaignName}</b> · {done && m.finishedAt ? formatDate(m.finishedAt) : `dijadwalkan ${formatDate(m.plannedAt ?? m.dueDate)}`}
              {m.technicianName && ` · oleh ${m.technicianName}`}
            </span>
            <span className="flex items-center gap-3">
              <Chip tone={PM_STATUS_META[m.status]?.tone ?? "neutral"}>{PM_STATUS_META[m.status]?.label ?? m.status}</Chip>
              <Link href={`/maintenance/${m.id}`}>{done ? "Lihat" : "Buka"}</Link>
            </span>
          </div>
        );
      })}
    </div>
  );
}

const fileHref = (id: string) => `/api/files/${id}`;

function Documents({ documents, files }: { documents: AssetDocument[]; files: FileRecord[] }) {
  if (documents.length === 0 && files.length === 0) {
    return <div className={PAD}><EmptyState title="Belum ada dokumen">Berita acara dan lampiran dari setiap catatan akan muncul di sini.</EmptyState></div>;
  }
  return (
    <ul className="m-0 flex list-none flex-col gap-2.5 px-6 py-5">
      {documents.map((d) => (
        <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line px-4 py-3">
          <span>
            {d.typeLabel}
            <span className="t-id ml-2 text-[13px]">{d.docNumber}</span>
            <span className="block t-caption text-ink-muted">
              {formatDate(d.docDate)}
              {d.isLegacy && " · arsip kertas"}
              {d.files.length > 0 && ` · ${d.files.length} file`}
            </span>
          </span>
          <span className="flex flex-wrap items-center gap-3">
            <Chip tone={DOC_STATUS_META[d.status].tone}>{DOC_STATUS_META[d.status].label}</Chip>
            {!d.isLegacy && (
              <a href={`/api/documents/${d.id}/pdf`} target="_blank" rel="noopener noreferrer" title="Cetak atau lihat PDF">
                Cetak
              </a>
            )}
            {d.status === "waiting_signature" && <Link href={`/documents?upload=${d.id}`}>Upload scan</Link>}
            {d.files.map((f, i) => (
              <Link key={f.id} href={fileHref(f.id)} prefetch={false}>{d.files.length > 1 ? `Unduh ${i + 1}` : "Unduh"}</Link>
            ))}
          </span>
        </li>
      ))}
      {files.map((f) => (
        <li key={f.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line px-4 py-3">
          <span>
            {FILE_KIND_LABEL[f.kind] ?? "Lampiran"}
            <span className="block t-caption text-ink-muted">{f.fileName} · {formatDate(f.createdAt)}</span>
          </span>
          <Link href={fileHref(f.id)} prefetch={false}>Unduh</Link>
        </li>
      ))}
    </ul>
  );
}

function SystemInfo({ asset, unit }: { asset: Asset; unit: Unit | null }) {
  return (
    <div className={PAD}>
      <span className="text-ink-muted">Untuk admin. Label QR berisi nomor aset; ID sistem dipakai di database dan tidak pernah berubah.</span>
      <dl className="m-0 grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-x-6 gap-y-3.5">
        <DefinitionItem label="ID aset">
          <span className="flex items-center gap-1">
            <span className="t-uuid text-ink-muted">{asset.id}</span>
            <CopyButton value={asset.id} label="Salin ID aset" />
          </span>
        </DefinitionItem>
        <DefinitionItem label="Isi label QR"><span className="t-id">{asset.assetNumber}</span></DefinitionItem>
        <DefinitionItem label="Unit">{unit?.name ?? "—"}</DefinitionItem>
        <DefinitionItem label="Dibuat">{formatDate(asset.createdAt)}{asset.createdByName && ` · oleh ${asset.createdByName}`}</DefinitionItem>
        <DefinitionItem label="Terakhir diubah">{formatDateTime(asset.updatedAt)}{asset.updatedByName && ` · oleh ${asset.updatedByName}`}</DefinitionItem>
      </dl>
    </div>
  );
}
