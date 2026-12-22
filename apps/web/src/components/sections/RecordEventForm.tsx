"use client";

import { useActionState, useState, useTransition, type FormEvent } from "react";
import { recordEventAction, type RecordEventState } from "@/actions/record-event";
import { ButtonLink } from "@/components/elements/Button";
import { Card } from "@/components/elements/Card";
import { Chip } from "@/components/elements/Chip";
import { Input, Select, Textarea } from "@/components/elements/Input";
import { SuggestInput } from "@/components/elements/SuggestInput";
import { Icon } from "@/components/elements/Icon";
import { ChoiceCard } from "@/components/blocks/ChoiceCard";
import { FormField, RequiredNote } from "@/components/blocks/FormField";
import { StatusChip } from "@/components/blocks/StatusChip";
import { SubmitButton } from "@/components/blocks/SubmitButton";
import { EmployeeField } from "@/components/sections/EmployeeField";
import type { Asset, AssetEvent, RecordOptions } from "@/lib/api";
import { dateInputValue, formatDateTime } from "@/lib/format";
import { CONDITION_LABEL, EVENT_META, type AssetCondition, type AssetStatus } from "@/lib/labels";

export type Kind = "handover" | "return" | "move" | "repair" | "upgrade" | "lost" | "dispose" | "correction";
type DocMode = "generate" | "upload" | "later";

const TYPES: { key: Kind; label: string; desc: string }[] = [
  { key: "handover", label: "Serah terima", desc: "Diberikan ke pemakai" },
  { key: "return", label: "Pengembalian", desc: "Kembali ke stok IT" },
  { key: "move", label: "Pindah lokasi", desc: "Pemakai tetap sama" },
  { key: "repair", label: "Perbaikan", desc: "Oleh IT atau vendor" },
  { key: "upgrade", label: "Upgrade", desc: "Ganti atau tambah komponen" },
  { key: "lost", label: "Hilang", desc: "Wajib berita acara" },
  { key: "dispose", label: "Dihapuskan", desc: "Rusak total / dijual" },
  { key: "correction", label: "Koreksi", desc: "Memperbaiki catatan yang salah" },
];

/** Same guards as the API (applyEvent): a lost or disposed asset can't quietly come back into use. */
const allowedKinds = (status: AssetStatus): Kind[] =>
  status === "disposed" ? ["correction"] : status === "lost" ? ["return", "dispose", "correction"] : TYPES.map((t) => t.key);

/** What usually happens next for an asset in this state, so the form opens on it. */
const likelyKind = (a: Asset): Kind =>
  a.status === "available" ? "handover" : a.status === "repair" ? (a.picName ? "handover" : "return") : a.status === "lost" ? "return" : a.status === "disposed" ? "correction" : "move";

const DOC_MODES: { key: DocMode; label: string; desc: string }[] = [
  { key: "generate", label: "Buat dari aplikasi", desc: "PDF siap cetak berisi data aset dan QR untuk upload balik" },
  { key: "upload", label: "Upload yang sudah ada", desc: "Dokumen kertas sudah ditandatangani dan di-scan" },
  { key: "later", label: "Nanti saja", desc: "Upload menyusul" },
];

const CONDITIONS = Object.entries(CONDITION_LABEL) as [AssetCondition, string][];
const GRID = "grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-x-5 gap-y-4";

const holderOf = (a: Asset) =>
  a.picName ? `${a.picName}${a.picDepartment ? ` · ${a.picDepartment}` : ""}` : a.status === "available" ? "Stok IT" : "—";

function preview(kind: Kind, asset: Asset, picName: string | null, location: string) {
  const status: AssetStatus =
    kind === "return" ? "available" : kind === "repair" ? "repair" : kind === "lost" ? "lost" : kind === "dispose" ? "disposed" : kind === "handover" ? "in_use" : asset.status;
  const holder =
    kind === "handover" ? picName ?? "[Nama penerima]"
    : kind === "correction" ? picName ?? holderOf(asset)
    : kind === "return" ? "Stok IT"
    : kind === "dispose" ? "—"
    : kind === "repair" ? `${asset.picName ?? "—"} (tetap)`
    : holderOf(asset);
  const loc =
    kind === "return" ? location || "Gudang IT"
    : kind === "repair" ? "Tempat servis"
    : kind === "lost" ? "—"
    : kind === "handover" || kind === "move" ? location || "[Lokasi baru]"
    : kind === "dispose" ? location || "Gudang IT"
    : location || asset.location || "—";
  return { status, holder, loc };
}

interface Props { asset: Asset; events: AssetEvent[]; options: RecordOptions; userName: string; now: string; initialKind?: string; from?: string }

export function RecordEventForm({ asset, events, options, userName, now, initialKind, from }: Props) {
  const allowed = allowedKinds(asset.status);
  const [state, action] = useActionState<RecordEventState, FormData>(recordEventAction, {});
  const [pending, start] = useTransition();
  const [kind, setKind] = useState<Kind>(() => allowed.find((k) => k === initialKind) ?? likelyKind(asset));
  const [docMode, setDocMode] = useState<DocMode>("generate");
  // Back from repair usually means back to the same person.
  const [handoverTo, setHandoverTo] = useState(asset.status === "repair" ? asset.picName ?? "" : "");
  const [correctHolder, setCorrectHolder] = useState("");
  const [unitId, setUnitId] = useState(asset.unitId);
  const [location, setLocation] = useState("");
  const [hasFiles, setHasFiles] = useState(false);

  const sel = TYPES.find((t) => t.key === kind)!;
  const rule = options.rules.find((r) => r.eventType === kind) ?? null;
  const nextNumber = rule ? options.numbers[rule.prefix] : null;
  const picName = kind === "correction" ? correctHolder : handoverTo;
  const setPicName = kind === "correction" ? setCorrectHolder : setHandoverTo;
  const result = preview(kind, asset, picName.trim() || null, location);
  const unitName = (id: string) => options.units.find((u) => u.id === id)?.name ?? "—";
  const withUnit = kind === "handover" && options.units.length > 1;
  const docState = !rule ? { label: "Tidak wajib", tone: "neutral" as const } : docMode === "upload" ? { label: "Lengkap", tone: "success" as const } : { label: "Menunggu tanda tangan", tone: "warning" as const };
  const pickPerson = kind === "handover" || kind === "correction";
  const withLocation = kind === "handover" || kind === "return" || kind === "move" || kind === "correction" || kind === "dispose";

  // Submitting through a transition (not <form action>) keeps every field filled in when the API says no.
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    start(() => action(data));
  };

  return (
    <form onSubmit={submit} onChange={(e) => {
        const t: EventTarget = e.target;
        if (t instanceof HTMLInputElement && t.type === "file") setHasFiles(true);
      }} className="flex flex-wrap items-start gap-5">
      <input type="hidden" name="assetNumber" value={asset.assetNumber} />
      <input type="hidden" name="type" value={kind} />
      {from && <input type="hidden" name="from" value={from} />}
      <input type="hidden" name="docMode" value={rule ? docMode : ""} />

      <div className="flex min-w-0 flex-[2_1_560px] flex-col gap-5">
        <Card as="section" aria-labelledby="h-type">
          <h2 id="h-type" className="t-section m-0">2 · Apa yang terjadi?</h2>
          <div role="group" aria-labelledby="h-type" className="grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-3">
            {TYPES.map((t) => (
              <ChoiceCard key={t.key} label={t.label} description={t.desc} selected={t.key === kind} disabled={!allowed.includes(t.key)} onSelect={() => setKind(t.key)} />
            ))}
          </div>
          {allowed.length < TYPES.length && (
            <p className="t-caption m-0 text-ink-muted">
              {asset.status === "lost"
                ? "Aset ini tercatat hilang. Kalau sudah ketemu, catat pengembalian dulu."
                : "Aset ini sudah dihapuskan, jadi hanya bisa dikoreksi."}
            </p>
          )}
        </Card>

        <Card as="section" aria-labelledby="h-detail">
          <h2 id="h-detail" className="t-section m-0">3 · Detail {sel.label.toLowerCase()}</h2>

          {kind === "correction" && (
            <FormField label="Catatan yang dikoreksi" hint="Catatan lama tetap ada di riwayat; koreksi ditambahkan sebagai catatan baru.">
              <Select name="correctsId" required defaultValue="">
                <option value="" disabled>Pilih catatan</option>
                {events.filter((e) => e.type !== "correction").map((e) => (
                  <option key={e.id} value={e.id}>
                    {EVENT_META[e.type].label} · {formatDateTime(e.occurredAt)} · {e.summary}
                  </option>
                ))}
              </Select>
            </FormField>
          )}

          {(pickPerson || withLocation) && (
            <div className={GRID}>
              {pickPerson ? (
                <EmployeeField
                  key={kind}
                  label={kind === "correction" ? "Pemakai yang benar" : "Penerima"}
                  employees={options.employees}
                  departments={options.departments}
                  unitId={kind === "handover" ? unitId : asset.unitId}
                  current={asset.employeeId ? { id: asset.employeeId, name: asset.picName ?? "" } : undefined}
                  value={picName}
                  onChange={setPicName}
                  placeholder={kind === "correction" ? "Kosongkan kalau tidak diubah" : "Cari atau ketik nama"}
                  required={kind === "handover"}
                />
              ) : kind !== "dispose" && (
                <FormField label={kind === "return" ? "Dikembalikan oleh" : "Pemakai"}>
                  <Input value={holderOf(asset)} readOnly />
                </FormField>
              )}
              <FormField label={kind === "correction" ? "Lokasi yang benar" : kind === "dispose" ? "Disimpan di" : "Lokasi baru"}>
                <SuggestInput
                  name="location"
                  options={options.locations}
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder={kind === "return" || kind === "dispose" ? "Gudang IT" : "Cari atau ketik lokasi"}
                  required={kind === "handover" || kind === "move"}
                />
              </FormField>
              {withUnit && (
                <FormField label="Unit aset">
                  <Select name="unitId" value={unitId} onChange={(e) => setUnitId(e.target.value)}>
                    {options.units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                  </Select>
                </FormField>
              )}
              {(kind === "handover" || kind === "return" || kind === "correction") && (
                <FormField label="Kondisi">
                  <Select name="condition" defaultValue={kind === "correction" ? "" : asset.condition ?? "good"}>
                    {kind === "correction" && <option value="">Tidak diubah</option>}
                    {CONDITIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </Select>
                </FormField>
              )}
              {(kind === "handover" || kind === "return") && (
                <FormField label="Kelengkapan">
                  <Input name="accessories" defaultValue={asset.accessories ?? ""} placeholder="mis. Charger, tas" />
                </FormField>
              )}
            </div>
          )}

          {kind === "repair" && (
            <div className={GRID}>
              <FormField label="Diperbaiki oleh">
                <Select name="repairBy" defaultValue="vendor">
                  <option value="vendor">Tempat servis / vendor</option>
                  <option value="internal">Tim IT sendiri</option>
                </Select>
              </FormField>
              <FormField label="No. tiket (kalau ada)"><Input name="ticketNo" placeholder="mis. INC-004512" /></FormField>
              <FormField label="Perkiraan selesai"><Input name="estimatedDone" type="date" /></FormField>
              <FormField label="Perangkat pengganti sementara" hint={options.spares.length ? "Pilih dari stok yang tersedia. Otomatis tercatat sebagai pinjaman di perangkat itu." : "Belum ada perangkat yang tersedia di stok unit ini."}>
                <Select name="replacementNumber" defaultValue="" disabled={!asset.picName}>
                  <option value="">Tidak ada</option>
                  {options.spares.map((a) => <option key={a.assetNumber} value={a.assetNumber}>{[a.assetNumber, a.hostname, a.description].filter(Boolean).join(" · ")}</option>)}
                </Select>
              </FormField>
            </div>
          )}

          {(kind === "lost" || kind === "dispose") && (
            <div className="flex gap-3 rounded-md bg-warning-bg px-4 py-3 text-warning-fg">
              {kind === "lost"
                ? "Lampirkan berita acara kehilangan di bagian Dokumen. Aset akan ditandai hilang."
                : "Lampirkan berita acara penghapusan di bagian Dokumen. Aset tidak muncul lagi di daftar aktif."}
            </div>
          )}

          <div className={GRID}>
            <FormField label="Tanggal"><Input name="occurredAt" type="date" defaultValue={dateInputValue()} max={dateInputValue()} required /></FormField>
            {kind !== "repair" && kind !== "correction" && <FormField label="No. tiket (kalau ada)"><Input name="ticketNo" /></FormField>}
            <FormField label="Foto kondisi"><Input name="photos" type="file" accept="image/*" multiple /></FormField>
          </div>
          <FormField label="Catatan">
            <Textarea name="note" required={kind === "correction"} placeholder={kind === "correction" ? "Apa yang salah dan apa yang benar" : "Tulis ringkas apa yang terjadi"} />
          </FormField>
        </Card>

        <Card as="section" aria-labelledby="h-doc">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="h-doc" className="t-section m-0">4 · Dokumen</h2>
            <Chip tone={rule ? "accent" : "neutral"}>{rule ? `Wajib: ${rule.label}` : "Tidak wajib"}</Chip>
          </div>
          {rule ? (
            <>
              <div role="radiogroup" aria-labelledby="h-doc" className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3">
                {DOC_MODES.map((m) => (
                  <ChoiceCard key={m.key} radio minHeight="min-h-[88px]" label={m.label} description={m.desc} selected={m.key === docMode} onSelect={() => setDocMode(m.key)} />
                ))}
              </div>
              {docMode === "generate" && (
                <div className="flex flex-wrap items-center gap-3 rounded-md border border-line bg-page px-4 py-3">
                  <span className="flex text-primary"><Icon name="file" /></span>
                  <span className="flex-[1_1_260px]">
                    {rule.label} {nextNumber && <span className="t-id text-[13px]">{nextNumber}</span>}
                    <span className="block t-caption text-ink-muted">
                      Nomor diambil saat disimpan. Cetak dokumen dari menu Dokumen atau detail aset, minta tanda tangan, lalu upload hasil scan atau foto.
                    </span>
                  </span>
                </div>
              )}
              {docMode === "upload" && (
                <FormField label="File dokumen bertanda tangan" hint={`PDF atau foto, semua masuk ke satu dokumen${nextNumber ? ` (${nextNumber})` : ""}. Maks. 20 MB per file.`}>
                  <Input name="documentFiles" type="file" accept="application/pdf,image/*" multiple required />
                </FormField>
              )}
              {docMode === "later" && (
                <p className="t-label m-0 text-warning-fg">Catatan tetap tersimpan, tapi masuk daftar &ldquo;Dokumen belum lengkap&rdquo; sampai dokumennya diupload.</p>
              )}
            </>
          ) : (
            <FormField label="Lampiran" hint="Mis. nota servis atau surat jalan vendor.">
              <Input name="attachments" type="file" accept="application/pdf,image/*" multiple />
            </FormField>
          )}
        </Card>
      </div>

      <aside aria-labelledby="h-preview" className="flex min-w-0 flex-[1_1_320px] flex-col gap-5 lg:sticky lg:top-[calc(var(--topbar-height)+1.25rem)]">
        <Card as="section">
          <h2 id="h-preview" className="t-section m-0">Setelah disimpan</h2>
          <table className="w-full border-collapse text-[13px] leading-5">
            <thead>
              <tr>
                <th scope="col"><span className="sr-only">Data</span></th>
                <th scope="col" className="px-2 py-2 text-left text-[12px] font-semibold tracking-[0.04em] text-ink-muted uppercase">Sekarang</th>
                <th scope="col" className="px-2 py-2 text-left text-[12px] font-semibold tracking-[0.04em] text-ink-muted uppercase">Nanti</th>
              </tr>
            </thead>
            <tbody>
              {[
                ["Status", <StatusChip key="a" status={asset.status} />, <StatusChip key="b" status={result.status} />],
                ["Dipakai oleh", holderOf(asset), result.holder],
                ["Lokasi", asset.location ?? "—", result.loc],
                ...(withUnit ? [["Unit", unitName(asset.unitId), unitName(unitId)]] : []),
                ["Dokumen", "—", <Chip key="d" tone={docState.tone}>{docState.label}</Chip>],
              ].map(([label, current, next]) => (
                <tr key={label as string} className="border-t border-line-subtle align-top">
                  <td className="px-2 py-2 text-ink-muted">{label}</td>
                  <td className="px-2 py-2">{current}</td>
                  <td className="px-2 py-2 [&>span]:whitespace-normal">{next}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <span className="block t-caption text-ink-muted">Dicatat oleh {userName} · {formatDateTime(now)}</span>
        </Card>
        {state.error && !pending && <p role="alert" className="m-0 rounded-md bg-danger-bg px-4 py-3 text-danger-fg">{state.error}</p>}
        {pending && hasFiles && <p role="status" className="t-label m-0 text-ink-muted">Mengupload… jangan tutup halaman ini.</p>}
        <div className="flex flex-wrap items-center justify-end gap-3">
          <RequiredNote className="mr-auto" />
          <ButtonLink href={from ?? `/assets/${encodeURIComponent(asset.assetNumber)}`}>Batal</ButtonLink>
          <SubmitButton pending={pending} pendingLabel="Menyimpan…">Simpan</SubmitButton>
        </div>
      </aside>
    </form>
  );
}
