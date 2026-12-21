"use client";

import { useState } from "react";
import { addTemplateItemAction, updateTemplateItemAction, type PmState } from "@/actions/maintenance";
import { ButtonLink } from "@/components/elements/Button";
import { Input, Select } from "@/components/elements/Input";
import { FormField } from "@/components/blocks/FormField";
import { FormFooter } from "@/components/blocks/FormSection";
import { FormMessage } from "@/components/blocks/FormMessage";
import { SubmitButton } from "@/components/blocks/SubmitButton";
import type { ChecklistTemplateItem } from "@/lib/api";
import { useFormAction } from "@/lib/use-form-action";

const DEFAULT_GROUPS = [
  "Persiapan",
  "Perangkat keras",
  "Software & OS",
  "Keamanan",
  "Jaringan",
  "Kebersihan",
  "Penutup",
];

interface Props {
  templateId: string;
  item?: ChecklistTemplateItem | null;
  existingGroups?: string[];
  backHref: string;
}

export function TemplateItemForm({ templateId, item, existingGroups = [], backHref }: Props) {
  const isEditing = Boolean(item);
  const action = isEditing ? updateTemplateItemAction : addTemplateItemAction;
  const [state, onSubmit, pending] = useFormAction<PmState>(action, {});
  const [checkType, setCheckType] = useState<"auto" | "manual">(item?.checkType ?? "manual");

  const groups = Array.from(new Set([...DEFAULT_GROUPS, ...existingGroups]));

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5 rounded-lg border border-line bg-card p-6">
      <input type="hidden" name="templateId" value={templateId} />
      {isEditing && <input type="hidden" name="itemId" value={item!.id} />}

      <FormField label="Item pemeriksaan" hint="Deskripsi apa yang harus diperiksa oleh teknisi.">
        <Input name="label" defaultValue={item?.label ?? ""} placeholder="mis. Cek kondisi fisik dan kebersihan kipas pendingin" required />
      </FormField>

      <FormField label="Kategori / Grup item" hint="Pilih kategori pemeriksaan atau ketik baru.">
        <div className="flex flex-col gap-2">
          <Input
            name="itemGroup"
            defaultValue={item?.itemGroup ?? "Perangkat keras"}
            placeholder="mis. Perangkat keras, Software & OS, Keamanan"
            list="item-groups-list"
            required
          />
          <datalist id="item-groups-list">
            {groups.map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
        </div>
      </FormField>

      <FormField label="Metode pemeriksaan" hint="Manual: teknisi mencentang sendiri. Otomatis: diisi dari hasil alat PM.">
        <Select name="checkType" value={checkType} onChange={(e) => setCheckType(e.target.value as "auto" | "manual")}>
          <option value="manual">Manual (Diverifikasi teknisi di lapangan)</option>
          <option value="auto">Otomatis (dari alat PM)</option>
        </Select>
      </FormField>

      {checkType === "auto" && (
        <FormField
          label="Nomor item di hasil alat"
          hint="Nomor item pada hasil alat PM (mis. 6 untuk kesehatan disk, 8 untuk baterai, 11 untuk pembaruan Windows)."
        >
          <Input name="autoKey" type="number" min={1} max={999} defaultValue={item?.autoKey ?? ""} placeholder="mis. 8" required={checkType === "auto"} />
        </FormField>
      )}

      {isEditing && (
        <FormField label="Status item">
          <Select name="isActive" defaultValue={item?.isActive ? "true" : "false"}>
            <option value="true">Aktif</option>
            <option value="false">Nonaktif (Disembunyikan saat pemeriksaan)</option>
          </Select>
        </FormField>
      )}

      <FormMessage state={state} />

      <FormFooter>
        <ButtonLink href={backHref} scroll={false}>
          Batal
        </ButtonLink>
        <SubmitButton pending={pending} pendingLabel={isEditing ? "Menyimpan…" : "Menambahkan…"}>
          {isEditing ? "Simpan perubahan" : "Tambah item"}
        </SubmitButton>
      </FormFooter>
    </form>
  );
}
