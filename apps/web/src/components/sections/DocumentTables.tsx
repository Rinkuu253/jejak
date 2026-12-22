import Link from "@/components/elements/Link";
import type { ReactNode } from "react";
import { Button, buttonClass, ButtonLink } from "@/components/elements/Button";
import { Chip } from "@/components/elements/Chip";
import { Icon } from "@/components/elements/Icon";
import { EmptyState } from "@/components/blocks/EmptyState";
import { TD, TH } from "@/components/sections/AssetTable";
import type { DocumentListItem } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { DOC_STATUS_META, DOC_TYPE_SHORT } from "@/lib/labels";

const Id = ({ children }: { children: ReactNode }) => <span className="t-id text-[13px]">{children}</span>;
const AssetLink = ({ n }: { n: string | null }) =>
  n ? <Link href={`/assets/${encodeURIComponent(n)}`} className="t-id text-[13px]">{n}</Link> : <span className="text-ink-muted">—</span>;

/** "hari ini" / "3 hari"; papers waiting longer than 3 days are highlighted. */
function age(iso: string) {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return { text: days <= 0 ? "hari ini" : `${days} hari`, late: days > 3 };
}

function Frame({ head, children, empty, footer, minWidth = 900 }: { head: string[]; children: ReactNode; empty: ReactNode | false; footer?: ReactNode; minWidth?: number }) {
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-card">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[14px] leading-5 text-ink" style={{ minWidth }}>
          <thead>
            <tr>{head.map((h, i) => <th key={i} scope="col" className={TH}>{h || <span className="sr-only">Aksi</span>}</th>)}</tr>
          </thead>
          <tbody>
            {empty && <tr><td colSpan={head.length} className="p-5">{empty}</td></tr>}
            {children}
          </tbody>
        </table>
      </div>
      {footer}
    </div>
  );
}

export function WaitingTable({ rows, uploadHref, canUpload, footer }: { rows: DocumentListItem[]; uploadHref: (id: string) => string; canUpload: boolean; footer: ReactNode }) {
  return (
    <Frame
      head={["No. dokumen", "Jenis", "Aset", "Untuk", "Dibuat", ""]}
      empty={rows.length === 0 && <EmptyState title="Semua dokumen sudah lengkap">Tidak ada berita acara yang menunggu scan bertanda tangan.</EmptyState>}
      footer={footer}
    >
      {rows.map((d) => {
        const a = age(d.createdAt);
        return (
          <tr key={d.id} className="group">
            <td className={TD}><Id>{d.docNumber}</Id></td>
            <td className={TD}>{DOC_TYPE_SHORT[d.typeKey] ?? d.typeLabel}</td>
            <td className={TD}><AssetLink n={d.assetNumber} /></td>
            <td className={TD}>{d.forName ?? "—"}</td>
            <td className={TD}>
              {formatDate(d.docDate)}
              <span className={`block t-caption ${a.late ? "text-warning-fg" : "text-ink-muted"}`}>{a.text}</span>
            </td>
            <td className={TD}>
              <div className="flex justify-end gap-2">
                <a
                  href={`/api/documents/${d.id}/pdf`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonClass({ variant: "ghost", className: "inline-flex h-9 items-center gap-1.5 px-3" })}
                  title="Cetak atau lihat PDF dokumen"
                >
                  <Icon name="file" />
                  Cetak
                </a>
                {canUpload && <ButtonLink variant="primary" href={uploadHref(d.id)} scroll={false} className="h-9">Upload scan</ButtonLink>}
              </div>
            </td>
          </tr>
        );
      })}
    </Frame>
  );
}

export function AllDocumentsTable({ rows, uploadHref, canUpload, footer }: { rows: DocumentListItem[]; uploadHref: (id: string) => string; canUpload: boolean; footer: ReactNode }) {
  return (
    <Frame
      head={["No. dokumen", "Jenis", "Aset", "Tanggal", "Status", "Versi", ""]}
      empty={rows.length === 0 && <EmptyState title="Tidak ada dokumen yang cocok">Coba ubah kata kunci atau jenis.</EmptyState>}
      footer={footer}
    >
      {rows.map((d) => (
        <tr key={d.id} className="group">
          <td className={TD}><Id>{d.docNumber}</Id></td>
          <td className={TD}>{DOC_TYPE_SHORT[d.typeKey] ?? d.typeLabel}</td>
          <td className={TD}><AssetLink n={d.assetNumber} /></td>
          <td className={TD}>{formatDate(d.docDate)}</td>
          <td className={TD}>
            {d.isLegacy ? <Chip tone="neutral">Arsip lama</Chip> : <Chip tone={DOC_STATUS_META[d.status].tone}>{DOC_STATUS_META[d.status].label}</Chip>}
          </td>
          <td className={TD}>
            {d.version || "—"}
            {d.version > 1 && <span className="block t-caption text-ink-muted">scan ulang</span>}
          </td>
          <td className={TD}>
            <div className="flex items-center justify-end gap-3">
              {/* Old paper archive: the scan is the original; printing a fresh one would forge it. */}
              {!d.isLegacy && (
                <a href={`/api/documents/${d.id}/pdf`} target="_blank" rel="noopener noreferrer" title="Cetak atau lihat PDF">
                  Cetak
                </a>
              )}
              {d.latestFileId && <a href={`/api/files/${d.latestFileId}`}>Unduh</a>}
              {canUpload && d.status !== "cancelled" && (
                <Link href={uploadHref(d.id)} scroll={false}>{d.version ? "Ganti scan" : "Upload scan"}</Link>
              )}
            </div>
          </td>
        </tr>
      ))}
    </Frame>
  );
}
