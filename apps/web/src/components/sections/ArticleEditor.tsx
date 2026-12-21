"use client";

import { useState } from "react";
import { saveArticleAction, type KbState } from "@/actions/knowledge";
import { ButtonLink } from "@/components/elements/Button";
import { Input, Select, Textarea } from "@/components/elements/Input";
import { Icon } from "@/components/elements/Icon";
import { Chip } from "@/components/elements/Chip";
import { FormField } from "@/components/blocks/FormField";
import { FormMessage } from "@/components/blocks/FormMessage";
import { SubmitButton } from "@/components/blocks/SubmitButton";
import { FormFooter, FormSection } from "@/components/blocks/FormSection";
import type { KbArticleDetail, KbChecklistOption } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { KB_FOLLOW_UP_LABEL, KB_KIND_LABEL } from "@/lib/labels";
import { useFormAction } from "@/lib/use-form-action";

interface Props {
  article: KbArticleDetail | null;
  options: KbChecklistOption[];
  canEdit: boolean;
  closeHref: string;
}

const KIND_OPTIONS = Object.entries(KB_KIND_LABEL);

export function ArticleEditor({ article, options, canEdit, closeHref }: Props) {
  const [state, onSubmit, pending] = useFormAction<KbState>(saveArticleAction, {});
  const latest = article?.versions[0] ?? null;
  const [steps, setSteps] = useState<string[]>(latest?.steps.length ? latest.steps : [""]);
  const nextVersion = (article?.version ?? 0) + 1;
  const readOnly = !canEdit;

  const setStep = (i: number, v: string) => setSteps((s) => s.map((x, n) => (n === i ? v : x)));
  const removeStep = (i: number) => setSteps((s) => s.filter((_, n) => n !== i));

  // Items already covered by another published guide are shown but can't be picked for this one.
  const byTemplate = Array.from(new Set(options.map((o) => o.templateName)));

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-6">
      <div className="flex flex-col gap-6 rounded-lg border border-line bg-card p-6">
        {article && (
          <div className="flex flex-wrap items-center gap-2">
            <Chip tone="success">Terbit · versi {article.version}</Chip>
            {article.status === "review" && <Chip tone="danger">Perlu ditinjau</Chip>}
            {article.reviewedAt && <span className="t-caption text-ink-muted">Ditinjau {formatDateTime(article.reviewedAt)}</span>}
          </div>
        )}
        {article && <input type="hidden" name="id" value={article.id} />}

        <fieldset disabled={readOnly} className="m-0 flex min-w-0 flex-col gap-5 border-0 p-0">
          <FormSection title="Panduan">
            <FormField label="Judul">
              <Input name="title" required defaultValue={article?.title ?? ""} placeholder="mis. Cek kesehatan baterai laptop" />
            </FormField>
            <FormField label="Jenis">
              <Select name="kind" defaultValue={article?.kind ?? "checklist_guide"}>
                {KIND_OPTIONS.map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Item checklist" hint="Panduan ini muncul di layar PM untuk item ini.">
              <Select name="checklistItemId" defaultValue={article?.checklistItemId ?? ""}>
                <option value="">Tanpa item (panduan umum)</option>
                {byTemplate.map((tpl) => (
                  <optgroup key={tpl} label={tpl}>
                    {options
                      .filter((o) => o.templateName === tpl)
                      .map((o) => {
                        const taken = !!o.guideArticleId && o.guideArticleId !== article?.id;
                        return (
                          <option key={o.id} value={o.id} disabled={taken}>
                            {o.label}
                            {taken ? ` (sudah ada: ${o.guideTitle})` : ""}
                          </option>
                        );
                      })}
                  </optgroup>
                ))}
              </Select>
            </FormField>
            <FormField label="Ringkasan" hint="1–2 kalimat: apa yang dicek dan kenapa penting.">
              <Textarea name="summary" required rows={2} defaultValue={latest?.summary ?? ""} />
            </FormField>
          </FormSection>

          <FormSection title="Langkah">
            <FormField label="Langkah-langkah" hint="Satu langkah per baris. Ditampilkan berurutan kepada teknisi.">
              <ol className="m-0 flex list-none flex-col gap-2 p-0">
                {steps.map((step, i) => (
                  <li key={i} className="flex items-center gap-2">
                    <span className="w-6 shrink-0 text-center text-[13px] font-semibold text-ink-muted">{i + 1}</span>
                    <Input
                      name="step"
                      aria-label={`Langkah ${i + 1}`}
                      value={step}
                      onChange={(e) => setStep(i, e.target.value)}
                      className="min-w-0 flex-1"
                    />
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => removeStep(i)}
                        aria-label={`Hapus langkah ${i + 1}`}
                        className="focus-ring inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-md text-ink-muted hover:bg-neutral-bg"
                      >
                        <Icon name="close" />
                      </button>
                    )}
                  </li>
                ))}
              </ol>
            </FormField>
            {!readOnly && (
              <button
                type="button"
                onClick={() => setSteps((s) => [...s, ""])}
                className="focus-ring -mt-2 inline-flex h-9 w-fit cursor-pointer items-center gap-2 rounded-md px-3 text-[14px] font-medium text-primary hover:bg-primary-bg"
              >
                <Icon name="plus" /> Tambah langkah
              </button>
            )}
          </FormSection>

          <FormSection title="Kriteria">
            <FormField label="Dianggap baik kalau">
              <Textarea name="passCriteria" rows={2} defaultValue={latest?.passCriteria ?? ""} />
            </FormField>
            <FormField label="Dianggap masalah kalau">
              <Textarea name="failCriteria" rows={2} defaultValue={latest?.failCriteria ?? ""} />
            </FormField>
            <FormField label="Kalau bermasalah, lakukan">
              <Textarea name="failAction" rows={2} defaultValue={latest?.failAction ?? ""} />
            </FormField>
          </FormSection>

          <FormSection title="Cakupan dan pengaturan">
            <FormField label="Berlaku untuk kelompok aset" hint="Pisahkan dengan koma. Kosongkan untuk semua kelompok.">
              <Input name="assetGroups" defaultValue={article?.assetGroups.join(", ") ?? ""} placeholder="laptop, pc" />
            </FormField>
            <FormField label="Tag" hint="Dipakai saat mencari. Pisahkan dengan koma.">
              <Input name="tags" defaultValue={article?.tags.join(", ") ?? ""} placeholder="baterai, laptop" />
            </FormField>
            <FormField label="Tindak lanjut bawaan">
              <Select name="defaultFollowUp" defaultValue={latest?.defaultFollowUp ?? ""}>
                <option value="">Tidak ada</option>
                {Object.entries(KB_FOLLOW_UP_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Perkiraan waktu (menit)">
              <Input name="estMinutes" type="number" min={1} max={600} defaultValue={latest?.estMinutes ?? ""} />
            </FormField>
            <FormField label="Tinjau ulang setiap">
              <Select name="reviewEveryMonths" defaultValue={String(article?.reviewEveryMonths ?? 12)}>
                <option value="6">6 bulan</option>
                <option value="12">12 bulan</option>
                <option value="24">24 bulan</option>
              </Select>
            </FormField>
            <label className="flex items-center gap-2 text-[14px]">
              <input type="checkbox" name="aiUsable" defaultChecked={article?.aiUsable ?? true} className="h-4 w-4" />
              <span>Boleh dipakai AI</span>
            </label>
          </FormSection>
        </fieldset>

        {article && article.versions.length > 0 && (
          <FormSection title="Riwayat versi">
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-[14px]">
              {article.versions.map((v) => (
                <li key={v.id}>
                  <b>v{v.version}</b> · {formatDateTime(v.createdAt)}
                  {v.createdByName && ` · ${v.createdByName}`} · {v.changeNote}
                </li>
              ))}
            </ul>
          </FormSection>
        )}

        {canEdit && (
          <FormSection title={article ? `Terbitkan versi ${nextVersion}` : "Terbitkan panduan"}>
            <FormField label={article ? "Catatan perubahan (wajib)" : "Catatan"} hint="Tampil di riwayat versi.">
              <Input name="changeNote" required defaultValue={article ? "" : "Versi pertama"} placeholder="mis. Tambah langkah cek fisik" />
            </FormField>
          </FormSection>
        )}

        <FormMessage state={state} />
      </div>

      {canEdit ? (
        <FormFooter>
          <ButtonLink href={closeHref} scroll={false}>
            Batal
          </ButtonLink>
          <SubmitButton pending={pending} pendingLabel="Menerbitkan…">
            {article ? `Terbitkan versi ${nextVersion}` : "Terbitkan panduan"}
          </SubmitButton>
        </FormFooter>
      ) : (
        <FormFooter>
          <ButtonLink href={closeHref} scroll={false}>
            Tutup
          </ButtonLink>
        </FormFooter>
      )}
    </form>
  );
}
