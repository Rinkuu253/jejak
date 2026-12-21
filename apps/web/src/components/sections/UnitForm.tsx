"use client";

import { deleteUnitAction, saveUnitAction, type FormState } from "@/actions/master";
import { ButtonLink } from "@/components/elements/Button";
import { Checkbox, Input, Textarea } from "@/components/elements/Input";
import { DeleteButton } from "@/components/blocks/DeleteButton";
import { FormField } from "@/components/blocks/FormField";
import { FormFooter, FormSection } from "@/components/blocks/FormSection";
import { FormMessage } from "@/components/blocks/FormMessage";
import { SubmitButton } from "@/components/blocks/SubmitButton";
import type { UnitDetail } from "@/lib/api";
import { useFormAction } from "@/lib/use-form-action";

export function UnitForm({ unit, canEdit, canDelete }: { unit?: UnitDetail; canEdit: boolean; canDelete: boolean }) {
  const [state, onSubmit, pending] = useFormAction<FormState>(saveUnitAction, {});
  // Asset numbers and document numbers carry the code, so it is frozen once assets exist.
  const codeLocked = !!unit && unit.assetCount > 0;
  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={onSubmit} className="flex flex-col gap-6 rounded-lg border border-line bg-card p-6">
        <fieldset disabled={!canEdit} className="m-0 flex flex-col gap-6 border-0 p-0">
          <input type="hidden" name="id" value={unit?.id ?? ""} />

          <FormSection title="Identitas">
            <FormField label="Nama unit" hint="Bebas ditulis, boleh diubah kapan saja.">
              <Input name="name" defaultValue={unit?.name} placeholder="mis. PT Contoh Sejahtera" required />
            </FormField>
            <FormField
              label="Kode singkat"
              hint={codeLocked ? "Tidak bisa diganti: sudah dipakai di nomor aset dan nomor dokumen." : "Harus sama dengan awalan nomor aset (mis. ACM di ACM-IT8024-NBK001)."}
            >
              <Input name="code" defaultValue={unit?.code} placeholder="mis. ACM" maxLength={10} className="uppercase" required readOnly={codeLocked} />
            </FormField>
          </FormSection>

          <FormSection title="Detail">
            <FormField label="Catatan"><Textarea name="note" defaultValue={unit?.note ?? ""} placeholder="Alamat atau keterangan lain" /></FormField>
            <Checkbox name="active" label="Unit aktif" defaultChecked={unit?.isActive ?? true} />
          </FormSection>
        </fieldset>

        <p className="t-caption m-0 text-ink-muted">ID unit dibuat otomatis saat disimpan dan tidak pernah berubah, walaupun nama unit diganti.</p>
        <FormMessage state={state} />

        {canEdit && (
          <FormFooter>
            <ButtonLink href="/units" scroll={false}>Batal</ButtonLink>
            <SubmitButton pending={pending} pendingLabel="Menyimpan…">{unit ? "Simpan perubahan" : "Tambah unit"}</SubmitButton>
          </FormFooter>
        )}
      </form>

      {unit && canDelete && (
        <div className="flex flex-col gap-2 rounded-lg border border-line-subtle px-6 py-4">
          <DeleteButton action={deleteUnitAction} id={unit.id} back="/units" label="Hapus unit" confirmText={`Hapus unit ${unit.name}? Hanya bisa kalau belum punya pengguna atau aset.`} />
        </div>
      )}
    </div>
  );
}
