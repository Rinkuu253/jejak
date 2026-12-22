"use client";

import { useActionState, useState, useTransition, type FormEvent } from "react";
import { archiveAction, type ArchiveState } from "@/actions/documents";
import { buttonClass } from "@/components/elements/Button";
import { Chip } from "@/components/elements/Chip";
import { Icon } from "@/components/elements/Icon";
import { SubmitButton } from "@/components/blocks/SubmitButton";
import { TD, TH } from "@/components/sections/AssetTable";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format";

export function ArchiveUploadForm({ prefixes }: { prefixes: { prefix: string; label: string }[] }) {
  const [state, run] = useActionState<ArchiveState, FormData>(archiveAction, {});
  const [pending, start] = useTransition();
  const [mode, setMode] = useState<"check" | "save">("check");
  const [missing, setMissing] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [checkedFor, setCheckedFor] = useState<string | null>(null);

  const rows = state.rows ?? [];
  const ready = rows.filter((r) => r.result === "ready").length;
  const saved = !state.dryRun && rows.some((r) => r.result === "saved");
  const canSave = state.dryRun && checkedFor === picked && ready > 0;

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const m = ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value === "save" ? "save" : "check";
    setMode(m);
    if (m === "check") setCheckedFor(picked);
    const data = new FormData(e.currentTarget);
    data.set("mode", m);
    start(() => run(data));
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <label className={cn("flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed bg-page p-8 text-center", missing ? "border-danger-fg" : "border-line-control")}>
        <span className="flex text-primary"><Icon name="upload" size={32} /></span>
        <span className="t-strong">{picked ? picked.split(":")[0] : "Pilih file arsip (bisa banyak sekaligus)"}</span>
        <span className="t-label text-ink-muted">PDF, JPG atau PNG · maks. 200 file · maks. 20 MB per file</span>
        {missing && <span role="alert" className="t-label font-medium text-danger-fg">Pilih file dulu.</span>}
        <input
          name="files"
          type="file"
          multiple
          required
          accept="application/pdf,image/*"
          className="sr-only"
          onInvalid={(e) => {
            e.preventDefault();
            setMissing(true);
          }}
          onChange={(e) => {
            const list = e.target.files;
            setMissing(false);
            setPicked(list && list.length ? `${list.length} file dipilih:${[...list].map((f) => f.name + f.size).join("|")}` : null);
          }}
        />
      </label>

      <div className="flex flex-wrap gap-5">
        <div className="flex flex-[1_1_320px] flex-col gap-2">
          <span className="t-strong">Format nama file</span>
          <code className="t-id rounded-md bg-page p-3 text-[13px]">NOMORASET_JENIS_TAHUN-BULAN-TANGGAL.pdf</code>
          <span className="t-label text-ink-muted">Contoh: ACM-IT8024-NBK001_BAST_2024-03-20.pdf</span>
        </div>
        <div className="flex flex-[1_1_320px] flex-col gap-2">
          <span className="t-strong">Kode jenis</span>
          <span className="t-label">{prefixes.map((p) => `${p.prefix} ${p.label.replace(/^Berita acara /, "").toLowerCase()}`).join(" · ")}</span>
        </div>
      </div>

      {state.error && !pending && <p role="alert" className="m-0 rounded-md bg-danger-bg px-4 py-3 text-danger-fg">{state.error}</p>}

      {rows.length > 0 && !pending && (
        <>
          {saved && (
            <p role="status" className="m-0 flex items-center gap-3 rounded-lg bg-success-bg px-4 py-3 text-success-fg">
              <Icon name="check" size={18} strokeWidth={2.5} />
              {rows.filter((r) => r.result === "saved").length} dokumen arsip tersimpan dan muncul di tab Dokumen setiap aset.
            </p>
          )}
          <div className="overflow-hidden rounded-lg border border-line">
            <div className="max-h-[420px] overflow-auto">
              <table className="w-full min-w-[820px] border-collapse">
                <thead className="sticky top-0 bg-card">
                  <tr>{["File", "Nomor aset", "Jenis", "Tanggal", "Hasil"].map((h) => <th key={h} scope="col" className={TH}>{h}</th>)}</tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i} className="group">
                      <td className={TD}>{r.fileName}</td>
                      <td className={TD}>{r.assetNumber ? <span className="t-id text-[13px]">{r.assetNumber}</span> : "—"}</td>
                      <td className={TD}>{r.typeLabel ?? "—"}</td>
                      <td className={TD}>{r.docDate && !Number.isNaN(new Date(r.docDate).getTime()) ? formatDate(r.docDate) : "—"}</td>
                      <td className={TD}>
                        {r.result === "error" ? (
                          <Chip tone="danger">{r.message}</Chip>
                        ) : r.result === "saved" ? (
                          <>
                            <Chip tone="success">Tersimpan</Chip>
                            <span className="block t-caption text-ink-muted">{r.docNumber}</span>
                          </>
                        ) : (
                          <Chip tone="success">Siap</Chip>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      <div className="flex flex-wrap justify-end gap-3">
        <SubmitButton variant={canSave ? "secondary" : "primary"} pending={pending && mode === "check"} pendingLabel="Memeriksa…">Periksa file</SubmitButton>
        {canSave && (
          <button type="submit" value="save" disabled={pending} aria-busy={pending || undefined} className={buttonClass({ variant: "primary" })}>
            {pending && mode === "save" ? "Mengupload…" : `Simpan ${ready} dokumen`}
          </button>
        )}
      </div>
    </form>
  );
}
