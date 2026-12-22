"use client";

import { useState } from "react";
import { deleteEmployeeAction, mergeEmployeeAction, saveEmployeeAction, type FormState } from "@/actions/master";
import { DeleteButton } from "@/components/blocks/DeleteButton";
import { FormField } from "@/components/blocks/FormField";
import { FormMessage } from "@/components/blocks/FormMessage";
import { FormFooter, FormSection } from "@/components/blocks/FormSection";
import { SubmitButton } from "@/components/blocks/SubmitButton";
import { ButtonLink } from "@/components/elements/Button";
import { Checkbox, Input, Select, Textarea } from "@/components/elements/Input";
import { SuggestInput } from "@/components/elements/SuggestInput";
import type { EmployeeOptions, EmployeeRow, Unit } from "@/lib/api";
import { useFormAction } from "@/lib/use-form-action";

export function EmployeeForm({ row, options, units, defaultUnitId, canEdit, canDelete }: {
  row?: EmployeeRow;
  options: EmployeeOptions;
  units: Unit[];
  defaultUnitId: string;
  canEdit: boolean;
  canDelete: boolean;
}) {
  const [state, onSubmit, pending] = useFormAction<FormState>(saveEmployeeAction, {});
  const [mergeState, onMerge, merging] = useFormAction<FormState>(mergeEmployeeAction, {});
  const [unitId, setUnitId] = useState(defaultUnitId);
  const others = options.employees.filter((e) => e.id !== row?.id && units.some((u) => u.id === e.unitId));
  const unitCode = (id: string) => (units.length > 1 ? units.find((u) => u.id === id)?.code : undefined);
  const holding = row ? row.assetCount + row.emailCount : 0;
  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={onSubmit} className="flex flex-col gap-6 rounded-lg border border-line bg-card p-6">
        <fieldset disabled={!canEdit} className="m-0 flex flex-col gap-6 border-0 p-0">
          <FormSection title="Identitas">
            <FormField label="Nama lengkap"><Input name="fullName" defaultValue={row?.fullName} placeholder="mis. Budi Santoso" maxLength={120} required autoComplete="off" /></FormField>
            <FormField label="NIK" hint="Untuk membedakan orang yang namanya sama."><Input name="employeeNo" defaultValue={row?.employeeNo ?? ""} maxLength={40} autoComplete="off" /></FormField>
            {units.length > 1 ? (
              <FormField label="Unit">
                <Select name="unitId" value={unitId} onChange={(e) => setUnitId(e.target.value)}>
                  {units.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.code})</option>)}
                </Select>
              </FormField>
            ) : (
              <input type="hidden" name="unitId" value={unitId} />
            )}
          </FormSection>
          <FormSection title="Detail">
            <FormField label="Departemen"><SuggestInput name="department" options={options.departments} defaultValue={row?.department ?? ""} placeholder="Cari atau ketik, mis. Finance" maxLength={120} /></FormField>
            <FormField label="Jabatan"><SuggestInput name="jobTitle" options={options.jobTitles ?? []} defaultValue={row?.jobTitle ?? ""} placeholder="Cari atau ketik, mis. Staf" maxLength={120} /></FormField>
            <FormField label="Catatan"><Textarea name="note" defaultValue={row?.note ?? ""} /></FormField>
            <Checkbox name="active" label="Masih bekerja" defaultChecked={row?.isActive ?? true} />
          </FormSection>
          <input type="hidden" name="id" value={row?.id ?? ""} />
        </fieldset>
        <FormMessage state={state} />
        {canEdit && (
          <FormFooter>
            <ButtonLink href="/employees">Batal</ButtonLink>
            <SubmitButton pending={pending} pendingLabel="Menyimpan…">{row ? "Simpan perubahan" : "Tambah karyawan"}</SubmitButton>
          </FormFooter>
        )}
      </form>

      {row && canDelete && others.length > 0 && (
        <form
          onSubmit={(e) => {
            const into = others.find((x) => x.id === new FormData(e.currentTarget).get("intoId"));
            if (into && !confirm(`Gabungkan ${row.fullName} ke ${into.fullName}? Aset dan emailnya ikut pindah, dan tidak bisa dipisah lagi.`)) return e.preventDefault();
            onMerge(e);
          }}
          className="flex flex-col gap-4 rounded-lg border border-line bg-card p-6"
        >
          <FormSection title="Gabungkan data dobel">
            <p className="m-0 text-ink-muted">Kalau orang yang sama tercatat dua kali. Aset, email, dan lisensinya pindah ke karyawan tujuan, dan data ini dihapus.</p>
            <input type="hidden" name="id" value={row.id} />
            <FormField label="Karyawan tujuan">
              <Select name="intoId" defaultValue="" required>
                <option value="" disabled>Pilih karyawan</option>
                {others.map((x) => <option key={x.id} value={x.id}>{[x.fullName, x.department, x.employeeNo && `NIK ${x.employeeNo}`, unitCode(x.unitId)].filter(Boolean).join(" · ")}</option>)}
              </Select>
            </FormField>
          </FormSection>
          <FormMessage state={mergeState} />
          <SubmitButton variant="secondary" className="self-start" pending={merging} pendingLabel="Menggabungkan…">Gabungkan</SubmitButton>
        </form>
      )}

      {row && canDelete && holding === 0 && (
        <div className="flex flex-col gap-2 rounded-lg border border-line-subtle px-6 py-4">
          <DeleteButton action={deleteEmployeeAction} id={row.id} back="/employees" label="Hapus karyawan" confirmText={`Hapus ${row.fullName} dari daftar? Kalau orangnya resign, cukup matikan "Masih bekerja".`} />
        </div>
      )}
    </div>
  );
}
