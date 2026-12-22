"use client";

import Link from "@/components/elements/Link";
import { useState } from "react";
import { Card } from "@/components/elements/Card";
import { Checkbox } from "@/components/elements/Input";
import { DefinitionItem } from "@/components/blocks/DefinitionItem";
import type { Asset, AssetLicense, AuditEntry } from "@/lib/api";
import { formatDate, formatNumber } from "@/lib/format";
import { AUDIT_RESULT_META, CONDITION_LABEL } from "@/lib/labels";

const GRID = "m-0 grid grid-cols-2 gap-x-5 gap-y-3.5";

export function CurrentStateCard({ asset, licenses, since, lastAudit, linkHolder }: { asset: Asset; licenses: AssetLicense[] | null; linkHolder: boolean; since: string | null; lastAudit: AuditEntry | null }) {
  const holder = asset.picName
    ? `${asset.picName}${asset.picDepartment ? ` · ${asset.picDepartment}` : ""}`
    : asset.status === "available" ? "Stok IT" : asset.status === "in_use" ? "Dipakai bersama" : "—";
  return (
    <Card as="section" aria-labelledby="h-now" className="flex-[1_1_400px] gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="h-now" className="t-section m-0">Kondisi saat ini</h2>
        <span className="t-caption text-ink-muted">Dicatat di aplikasi ini</span>
      </div>
      <dl className={GRID}>
        <DefinitionItem label="Dipakai oleh">{linkHolder && asset.employeeId ? <Link href={`/employees/${asset.employeeId}`}>{holder}</Link> : holder}</DefinitionItem>
        <DefinitionItem label="Lokasi">{asset.location ?? "—"}</DefinitionItem>
        <DefinitionItem label="Sejak">{since ? formatDate(since) : "—"}</DefinitionItem>
        <DefinitionItem label="Kondisi">{asset.condition ? CONDITION_LABEL[asset.condition] : "—"}</DefinitionItem>
        <DefinitionItem label="Kelengkapan">{asset.accessories ?? "—"}</DefinitionItem>
        <DefinitionItem label="Audit terakhir">
          {lastAudit?.at ? `${formatDate(lastAudit.at)} · ${(AUDIT_RESULT_META[lastAudit.result]?.label ?? lastAudit.result).toLowerCase()}` : "Belum pernah"}
        </DefinitionItem>
        {licenses && (
          <DefinitionItem label="Lisensi software">
            {licenses.length === 0
              ? "—"
              : licenses.map((l) => (
                  <span key={l.id} className="block">
                    <Link href={`/licenses/${l.id}`}>{l.name}</Link>
                    {l.daysLeft !== null && l.daysLeft < 0 && " (sudah habis)"}
                  </span>
                ))}
          </DefinitionItem>
        )}
      </dl>
    </Card>
  );
}

export function MasterDataCard({ asset }: { asset: Asset }) {
  const [showEmpty, setShowEmpty] = useState(false);
  const nbv = asset.netBookValue ? `Rp ${formatNumber(Number(asset.netBookValue))}` : null;
  const fields: [string, string | null][] = [
    ["Area", asset.area],
    ["Departemen pemilik", asset.owningDepartment],
    ["Grup aset", asset.assetGroup],
    ["Aset induk", asset.parentAssetNumber],
    ["Kelas akuntansi WIP", asset.wipAccountingClass],
    ["No. OPM", asset.opmNumber],
    ["No. FA", asset.faAssetNumber],
    ["Deskripsi", asset.description],
    ["No. seri", asset.serialNumber],
    ["Tingkat kritis", asset.criticality],
    ["Nilai buku", nbv],
  ];
  const shown = fields.filter(([, v]) => showEmpty || v);
  return (
    <Card as="section" aria-labelledby="h-master" className="flex-[1_1_400px] gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="h-master" className="t-section m-0">Data master aset</h2>
        <Checkbox label="Tampilkan kolom kosong" className="t-label min-h-0" checked={showEmpty} onChange={(e) => setShowEmpty(e.target.checked)} />
      </div>
      <dl className={GRID}>
        {shown.map(([label, value]) => (
          <DefinitionItem key={label} label={label} muted={!value}>
            {value || "Kosong"}
          </DefinitionItem>
        ))}
      </dl>
      <span className="block t-caption text-ink-muted">
        Dari data master aset{asset.masterSyncedAt ? ` · terakhir diperbarui ${formatDate(asset.masterSyncedAt)}` : ""}. Tidak bisa diubah di sini.
      </span>
    </Card>
  );
}
