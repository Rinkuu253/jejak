"use client";

import { useState } from "react";
import { deleteLicenseAction, saveLicenseAction, type FormState } from "@/actions/master";
import { DeleteButton } from "@/components/blocks/DeleteButton";
import { FormField } from "@/components/blocks/FormField";
import { FormMessage } from "@/components/blocks/FormMessage";
import { FormFooter, FormSection } from "@/components/blocks/FormSection";
import { SubmitButton } from "@/components/blocks/SubmitButton";
import { ButtonLink } from "@/components/elements/Button";
import { Input, Select, Textarea } from "@/components/elements/Input";
import { SuggestInput } from "@/components/elements/SuggestInput";
import type { LicenseRow, LicenseTarget, Unit } from "@/lib/api";
import { LICENSE_TARGET_LABEL } from "@/lib/labels";
import { useFormAction } from "@/lib/use-form-action";

const TARGET_HINT: Record<LicenseTarget, string> = {
  asset: "Dihitung per laptop, mis. Windows atau AutoCAD. Pemakainya ikut pemegang laptop.",
  employee: "Dihitung per orang, mis. Adobe Creative Cloud.",
  email: "Lisensi email, mis. Microsoft 365. Pemakainya ikut pemilik akun email.",
};

export function LicenseForm({ row, vendors, units, defaultUnitId, canEdit, canDelete }: {
  row?: LicenseRow;
  vendors: string[];
  units: Unit[];
  defaultUnitId: string;
  canEdit: boolean;
  canDelete: boolean;
}) {
  const [state, onSubmit, pending] = useFormAction<FormState>(saveLicenseAction, {});
  const [target, setTarget] = useState<LicenseTarget>(row?.target ?? "asset");
  const [start, setStart] = useState(row?.startDate ?? "");
  // The API refuses these two while seats are handed out.
  const locked = !!row && row.used > 0;
  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={onSubmit} className="flex flex-col gap-6 rounded-lg border border-line bg-card p-6">
        <fieldset disabled={!canEdit} className="m-0 flex flex-col gap-6 border-0 p-0">
          <FormSection title={row ? "Data lisensi" : "Lisensi"}>
            <FormField label="Nama lisensi"><Input name="name" defaultValue={row?.name} placeholder="mis. Microsoft 365 Business Basic" maxLength={160} required autoComplete="off" /></FormField>
            <FormField label="Vendor"><SuggestInput name="vendor" options={vendors} defaultValue={row?.vendor ?? ""} placeholder="Cari atau ketik, mis. Microsoft" maxLength={120} /></FormField>
            <FormField label="Dipasang ke" hint={locked ? "Tidak bisa diganti selama masih terpasang." : TARGET_HINT[target]}>
              <Select name="target" value={target} onChange={(e) => setTarget(e.target.value as LicenseTarget)} disabled={locked}>
                {(Object.keys(LICENSE_TARGET_LABEL) as LicenseTarget[]).map((t) => <option key={t} value={t}>{LICENSE_TARGET_LABEL[t]}</option>)}
              </Select>
            </FormField>
            {units.length > 1 ? (
              <FormField label="Unit" hint={locked ? "Tidak bisa diganti selama masih terpasang." : undefined}>
                <Select name="unitId" defaultValue={defaultUnitId} disabled={locked}>
                  {units.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.code})</option>)}
                </Select>
              </FormField>
            ) : (
              <input type="hidden" name="unitId" value={defaultUnitId} />
            )}
            <FormField label="Jumlah dibeli"><Input name="seats" type="number" min={1} max={1000000} step={1} defaultValue={row?.seats} required /></FormField>
          </FormSection>
          <FormSection title="Masa berlaku">
            <FormField label="Mulai"><Input name="startDate" type="date" value={start} onChange={(e) => setStart(e.target.value)} /></FormField>
            <FormField label="Habis" hint="Kosongkan kalau berlaku selamanya."><Input name="expiresAt" type="date" min={start || undefined} defaultValue={row?.expiresAt ?? ""} /></FormField>
            <FormField label="No. kontrak atau PO"><Input name="contractNo" defaultValue={row?.contractNo ?? ""} maxLength={120} /></FormField>
          </FormSection>
          <FormSection title="Detail">
            <FormField label="Catatan" hint="Jangan tulis product key atau password di sini."><Textarea name="note" defaultValue={row?.note ?? ""} /></FormField>
          </FormSection>
          <input type="hidden" name="id" value={row?.id ?? ""} />
        </fieldset>
        <FormMessage state={state} />
        {canEdit && (
          <FormFooter>
            <ButtonLink href="/licenses">Batal</ButtonLink>
            <SubmitButton pending={pending} pendingLabel="Menyimpan…">{row ? "Simpan perubahan" : "Tambah lisensi"}</SubmitButton>
          </FormFooter>
        )}
      </form>
      {row && canDelete && (
        <div className="flex flex-col gap-2 rounded-lg border border-line-subtle px-6 py-4">
          <DeleteButton action={deleteLicenseAction} id={row.id} back="/licenses" label="Hapus lisensi" confirmText={`Hapus ${row.name} dari daftar? Tidak bisa dibatalkan.`} />
        </div>
      )}
    </div>
  );
}
