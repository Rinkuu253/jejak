"use client";

import { useActionState, useState, useTransition, type FormEvent } from "react";
import { importAssetsAction, type ImportState } from "@/actions/asset-import";
import { ButtonLink, buttonClass } from "@/components/elements/Button";
import { Card } from "@/components/elements/Card";
import { Chip } from "@/components/elements/Chip";
import { Icon } from "@/components/elements/Icon";
import { Input } from "@/components/elements/Input";
import { FormField } from "@/components/blocks/FormField";
import { KpiCard } from "@/components/blocks/KpiCard";
import { SubmitButton } from "@/components/blocks/SubmitButton";
import { TD, TH } from "@/components/sections/AssetTable";
import type { ImportIssue } from "@/lib/api";
import { formatNumber } from "@/lib/format";
import type { Tone } from "@/lib/labels";

const LEVEL: Record<ImportIssue["level"], { label: string; tone: Tone }> = {
  error: { label: "Dilewati", tone: "danger" },
  warning: { label: "Perhatian", tone: "warning" },
  info: { label: "Info", tone: "neutral" },
};

export function AssetImportForm({ unitName, canExport }: { unitName: string; canExport: boolean }) {
  const [state, run] = useActionState<ImportState, FormData>(importAssetsAction, {});
  const [pending, start] = useTransition();
  const [mode, setMode] = useState<"check" | "import">("check");
  // The check result belongs to the file it was made for; picking another file asks for a new check.
  const [checkedFor, setCheckedFor] = useState<string | null>(null);
  const [fileKey, setFileKey] = useState<string | null>(null);

  const report = state.report;
  const checked = !!report?.dryRun && checkedFor === fileKey && !!fileKey;
  const done = report && !report.dryRun;

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const m = submitter?.value === "import" ? "import" : "check";
    setMode(m);
    const data = new FormData(e.currentTarget);
    data.set("mode", m);
    if (m === "check") setCheckedFor(fileKey);
    start(() => run(data));
  };

  return (
    <div className="flex max-w-[1100px] flex-col gap-5">
      <Card as="section" aria-labelledby="h-prepare">
        <h2 id="h-prepare" className="t-section m-0">1 · Siapkan file</h2>
        <p className="m-0 text-ink-muted">
          Pakai template, atau unduh data yang sudah ada lalu edit. Satu baris per perangkat. Kolom biru = data master. Kolom ungu
          (pemakai, lokasi, kondisi, kelengkapan) hanya dipakai untuk aset baru dan langsung tercatat di riwayat.
        </p>
        <div className="flex flex-wrap gap-3">
          <a href="/api/assets/template" className={buttonClass({})} download>
            <Icon name="file" />Unduh template
          </a>
          {canExport && (
            <a href="/api/assets/export" className={buttonClass({})} download>
              <Icon name="list" />Unduh data {unitName}
            </a>
          )}
        </div>
      </Card>

      <Card as="section" aria-labelledby="h-upload">
        <h2 id="h-upload" className="t-section m-0">2 · Upload dan periksa</h2>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <FormField label="File Excel (.xlsx)" hint={`Kode Unit kosong = ${unitName}. Maks. 5.000 baris.`}>
            <Input
              name="file"
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              required
              onChange={(e) => {
                const f = e.target.files?.[0];
                setFileKey(f ? `${f.name}:${f.size}:${f.lastModified}` : null);
              }}
            />
          </FormField>
          <p className="t-label m-0 text-ink-muted">&ldquo;Periksa file&rdquo; menjalankan impor lalu membatalkannya, jadi hasilnya persis seperti nanti tapi belum ada yang tersimpan.</p>
          {state.error && !pending && <p role="alert" className="m-0 rounded-md bg-danger-bg px-4 py-3 text-danger-fg">{state.error}</p>}
          <div className="flex flex-wrap justify-end gap-3">
            <SubmitButton variant={checked ? "secondary" : "primary"} pending={pending && mode === "check"} pendingLabel="Memeriksa…">
              Periksa file
            </SubmitButton>
            {checked && (
              <button type="submit" value="import" disabled={pending} aria-busy={pending || undefined} className={buttonClass({ variant: "primary" })}>
                {pending && mode === "import" ? "Mengimpor…" : `Impor sekarang (${formatNumber(report!.inserted + report!.updated)} aset)`}
              </button>
            )}
          </div>
        </form>
      </Card>

      {report && !pending && (
        <Card as="section" aria-labelledby="h-result" className="gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="h-result" className="t-section m-0">3 · {done ? "Hasil impor" : "Hasil pemeriksaan"}</h2>
            <span className="t-caption text-ink-muted">{state.fileName}</span>
          </div>
          {done ? (
            <div role="status" className="flex flex-wrap items-center gap-3 rounded-lg bg-success-bg px-4 py-3 text-success-fg">
              <Icon name="check" size={18} strokeWidth={2.5} />
              <span className="flex-1">Tersimpan. {formatNumber(report.inserted)} aset baru, {formatNumber(report.updated)} diperbarui.</span>
              <ButtonLink href="/assets" className="h-9">Lihat data aset</ButtonLink>
            </div>
          ) : (
            <p className="m-0 rounded-md bg-page px-4 py-3 text-ink-muted">Belum ada yang tersimpan. Cek ringkasan dan catatan di bawah, lalu pilih &ldquo;Impor sekarang&rdquo;.</p>
          )}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-4">
            <KpiCard label="Baris dibaca" value={formatNumber(report.total)} sub="dari file" />
            <KpiCard label="Aset baru" value={formatNumber(report.inserted)} sub="status Tersedia" color="var(--success-solid)" />
            <KpiCard label="Diperbarui" value={formatNumber(report.updated)} sub="data master" color="var(--primary)" />
            <KpiCard label="Diserahkan" value={formatNumber(report.assigned)} sub="ke pemakai dari file" color="var(--accent)" />
            <KpiCard label="Dilewati" value={formatNumber(report.issues.filter((i) => i.level === "error" && i.row).length + report.skipped)} sub="lihat catatan" color="var(--danger-fg)" />
          </div>
          {report.issues.length > 0 && (
            <div className="overflow-hidden rounded-lg border border-line">
              <div className="max-h-[420px] overflow-auto">
                <table className="w-full min-w-[560px] border-collapse">
                  <thead className="sticky top-0 bg-card">
                    <tr>{["Baris", "Jenis", "Catatan"].map((h) => <th key={h} scope="col" className={TH}>{h}</th>)}</tr>
                  </thead>
                  <tbody>
                    {report.issues.map((i, n) => (
                      <tr key={n} className="group">
                        <td className={`${TD} w-20 tabular-nums`}>{i.row ?? "—"}</td>
                        <td className={`${TD} w-28`}><Chip tone={LEVEL[i.level].tone}>{LEVEL[i.level].label}</Chip></td>
                        <td className={TD}>{i.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
