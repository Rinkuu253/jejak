"use client";

import { useState } from "react";
import { deleteEmailAction, saveEmailAction, type FormState } from "@/actions/master";
import { DeleteButton } from "@/components/blocks/DeleteButton";
import { FormField } from "@/components/blocks/FormField";
import { FormMessage } from "@/components/blocks/FormMessage";
import { FormFooter, FormSection } from "@/components/blocks/FormSection";
import { SubmitButton } from "@/components/blocks/SubmitButton";
import { ButtonLink } from "@/components/elements/Button";
import { Checkbox, Input, Select, Textarea } from "@/components/elements/Input";
import { EmployeeField } from "@/components/sections/EmployeeField";
import type { EmailKind, EmailRow, EmployeeOptions, Unit } from "@/lib/api";
import { useFormAction } from "@/lib/use-form-action";

export function EmailForm({ row, options, units, defaultUnitId, canEdit, canDelete }: {
  row?: EmailRow;
  options: EmployeeOptions;
  units: Unit[];
  defaultUnitId: string;
  canEdit: boolean;
  canDelete: boolean;
}) {
  const [state, onSubmit, pending] = useFormAction<FormState>(saveEmailAction, {});
  const [unitId, setUnitId] = useState(defaultUnitId);
  const [kind, setKind] = useState<EmailKind>(row?.kind ?? "personal");
  const shared = kind === "shared";
  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={onSubmit} className="flex flex-col gap-6 rounded-lg border border-line bg-card p-6">
        <fieldset disabled={!canEdit} className="m-0 flex flex-col gap-6 border-0 p-0">
          <FormSection title="Akun">
            <FormField label="Alamat email">
              <Input type="email" name="address" defaultValue={row?.address} placeholder="mis. nama@contoh.com" required autoComplete="off" />
            </FormField>
            <FormField label="Jenis">
              <Select name="kind" value={kind} onChange={(e) => setKind(e.target.value as EmailKind)}>
                <option value="personal">Email pribadi (satu orang)</option>
                <option value="shared">Email bersama (mis. finance@)</option>
              </Select>
            </FormField>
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
          <FormSection title={shared ? "Penanggung jawab" : "Pemakai"}>
            <EmployeeField
              label={shared ? "Nama penanggung jawab" : "Nama pemakai"}
              hint={shared ? "Boleh dikosongkan." : undefined}
              employees={options.employees}
              departments={options.departments}
              unitId={unitId}
              current={row?.employeeId ? { id: row.employeeId, name: row.employeeName ?? "" } : undefined}
              required={!shared}
            />
          </FormSection>
          <FormSection title="Detail">
            <FormField label="Catatan" hint="Jangan tulis password email di sini."><Textarea name="note" defaultValue={row?.note ?? ""} /></FormField>
            <Checkbox name="active" label="Email aktif" defaultChecked={row?.isActive ?? true} />
          </FormSection>
          <input type="hidden" name="id" value={row?.id ?? ""} />
        </fieldset>
        <FormMessage state={state} />
        {canEdit && (
          <FormFooter>
            <ButtonLink href="/emails">Batal</ButtonLink>
            <SubmitButton pending={pending} pendingLabel="Menyimpan…">{row ? "Simpan perubahan" : "Tambah email"}</SubmitButton>
          </FormFooter>
        )}
      </form>
      {row && canDelete && (
        <div className="flex flex-col gap-2 rounded-lg border border-line-subtle px-6 py-4">
          <DeleteButton action={deleteEmailAction} id={row.id} back="/emails" label="Hapus email" confirmText={`Hapus ${row.address} dari daftar? Kalau akunnya cuma sudah tidak dipakai, cukup matikan "Email aktif".`} />
        </div>
      )}
    </div>
  );
}
