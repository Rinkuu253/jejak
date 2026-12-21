"use client";

import { createTemplateAction, updateTemplateAction, type PmState } from "@/actions/maintenance";
import { ButtonLink } from "@/components/elements/Button";
import { Input, Select } from "@/components/elements/Input";
import { FormField } from "@/components/blocks/FormField";
import { FormFooter } from "@/components/blocks/FormSection";
import { FormMessage } from "@/components/blocks/FormMessage";
import { SubmitButton } from "@/components/blocks/SubmitButton";
import type { TemplateDetail, TemplateSummary } from "@/lib/api";
import { useFormAction } from "@/lib/use-form-action";

interface Props {
  template?: TemplateSummary | TemplateDetail | null;
  existingTemplates?: TemplateSummary[];
  existingGroups?: string[];
  backHref: string;
}

export function TemplateForm({ template, existingTemplates = [], existingGroups = [], backHref }: Props) {
  const isEditing = Boolean(template);
  const action = isEditing ? updateTemplateAction : createTemplateAction;
  const [state, onSubmit, pending] = useFormAction<PmState>(action, {});

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5 rounded-lg border border-line bg-card p-6">
      {isEditing && <input type="hidden" name="id" value={template!.id} />}

      <FormField label="Nama template" hint="Mis. Laptop / PC standar, Printer kantor, atau Server pusat.">
        <Input name="name" defaultValue={template?.name ?? ""} placeholder="Nama template checklist" required />
      </FormField>

      <FormField label="Kelompok aset (asset group)" hint="Kosongkan jika template ini dipakai untuk semua kelompok aset (template umum bawaan).">
        <div className="flex flex-col gap-2">
          <Input
            name="assetGroup"
            defaultValue={template?.assetGroup ?? ""}
            placeholder="mis. NBPC, PRN, MON, Server (atau kosong untuk umum)"
            list="asset-groups-list"
          />
          <datalist id="asset-groups-list">
            {existingGroups.map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
          {existingGroups.length > 0 && (
            <span className="text-[12px] text-ink-muted">Kelompok aset yang sudah ada di inventaris: {existingGroups.join(", ")}</span>
          )}
        </div>
      </FormField>

      {!isEditing && existingTemplates.length > 0 && (
        <FormField label="Salin item dari template lain (opsional)" hint="Semua item pemeriksaan dari template yang dipilih akan otomatis disalin ke template baru ini.">
          <Select name="copyFromId" defaultValue="">
            <option value="">-- Mulai dari checklist kosong --</option>
            {existingTemplates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} {t.assetGroup ? `(${t.assetGroup})` : "(Umum)"} — {t.itemCount} item
              </option>
            ))}
          </Select>
        </FormField>
      )}

      {isEditing && (
        <FormField label="Status template">
          <Select name="isActive" defaultValue={template?.isActive ? "true" : "false"}>
            <option value="true">Aktif (Dapat digunakan untuk kampanye PM)</option>
            <option value="false">Nonaktif (Diarsipkan)</option>
          </Select>
        </FormField>
      )}

      <FormMessage state={state} />

      <FormFooter>
        <ButtonLink href={backHref} scroll={false}>
          Batal
        </ButtonLink>
        <SubmitButton pending={pending} pendingLabel={isEditing ? "Menyimpan…" : "Membuat template…"}>
          {isEditing ? "Simpan perubahan" : "Buat template"}
        </SubmitButton>
      </FormFooter>
    </form>
  );
}
