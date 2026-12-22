"use client";

import { deleteLaptopModelAction, mergeLaptopModelAction, saveLaptopModelAction, type FormState } from "@/actions/master";
import { DeleteButton } from "@/components/blocks/DeleteButton";
import { FormField } from "@/components/blocks/FormField";
import { FormMessage } from "@/components/blocks/FormMessage";
import { FormFooter, FormSection } from "@/components/blocks/FormSection";
import { SubmitButton } from "@/components/blocks/SubmitButton";
import { ButtonLink } from "@/components/elements/Button";
import { Input, Select, Textarea } from "@/components/elements/Input";
import type { LaptopModel } from "@/lib/api";
import { useFormAction } from "@/lib/use-form-action";

export function LaptopModelForm({ model, models, canEdit, canDelete }: { model?: LaptopModel; models: LaptopModel[]; canEdit: boolean; canDelete: boolean }) {
  const [state, onSubmit, pending] = useFormAction<FormState>(saveLaptopModelAction, {});
  const [mergeState, onMerge, merging] = useFormAction<FormState>(mergeLaptopModelAction, {});
  const others = models.filter((m) => m.id !== model?.id);
  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={onSubmit} className="flex flex-col gap-6 rounded-lg border border-line bg-card p-6">
        <fieldset disabled={!canEdit} className="m-0 flex flex-col gap-4 border-0 p-0">
          <input type="hidden" name="id" value={model?.id ?? ""} />
          <FormField label="Merek"><Input name="brand" list="laptop-brands" defaultValue={model?.brand} placeholder="mis. Lenovo" maxLength={60} required autoComplete="off" /></FormField>
          <FormField label="Tipe" hint={model ? "Boleh diganti ke nama yang lebih enak dibaca. Hasil alat PM berikutnya tetap masuk ke tipe ini." : undefined}>
            <Input name="name" defaultValue={model?.name} placeholder="mis. ThinkPad E14 Gen 5" maxLength={120} required autoComplete="off" />
          </FormField>
          <FormField label="Catatan"><Textarea name="note" defaultValue={model?.note ?? ""} /></FormField>
          <datalist id="laptop-brands">{[...new Set(models.map((m) => m.brand))].map((b) => <option key={b} value={b} />)}</datalist>
        </fieldset>
        <FormMessage state={state} />
        {canEdit && (
          <FormFooter>
            <ButtonLink href="/laptop-models">Batal</ButtonLink>
            <SubmitButton pending={pending} pendingLabel="Menyimpan…">{model ? "Simpan perubahan" : "Tambah tipe"}</SubmitButton>
          </FormFooter>
        )}
      </form>

      {model && canDelete && others.length > 0 && (
        <form
          onSubmit={(e) => {
            const into = others.find((m) => m.id === new FormData(e.currentTarget).get("intoId"));
            if (into && !confirm(`Gabungkan ${model.brand} ${model.name} ke ${into.brand} ${into.name}? Tidak bisa dipisah lagi.`)) return e.preventDefault();
            onMerge(e);
          }}
          className="flex flex-col gap-4 rounded-lg border border-line bg-card p-6"
        >
          <FormSection title="Gabungkan ke tipe lain">
            <p className="m-0 text-ink-muted">Kalau satu tipe tercatat dengan dua nama. Semua laptopnya pindah ke tipe tujuan, dan tipe ini dihapus dari daftar.</p>
            <input type="hidden" name="id" value={model.id} />
            <FormField label="Tipe tujuan">
              <Select name="intoId" defaultValue="" required>
                <option value="">Pilih tipe</option>
                {others.map((m) => <option key={m.id} value={m.id}>{m.brand} {m.name} ({m.total})</option>)}
              </Select>
            </FormField>
          </FormSection>
          <FormMessage state={mergeState} />
          <SubmitButton variant="secondary" className="self-start" pending={merging} pendingLabel="Menggabungkan…">Gabungkan</SubmitButton>
        </form>
      )}

      {model && canDelete && model.total + model.gone === 0 && (
        <div className="flex flex-col gap-2 rounded-lg border border-line-subtle px-6 py-4">
          <DeleteButton action={deleteLaptopModelAction} id={model.id} back="/laptop-models" label="Hapus tipe" confirmText={`Hapus ${model.brand} ${model.name} dari daftar?`} />
        </div>
      )}
    </div>
  );
}
