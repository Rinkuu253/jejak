"use client";

import { assignLicenseAction, type FormState } from "@/actions/master";
import { FormField } from "@/components/blocks/FormField";
import { FormMessage } from "@/components/blocks/FormMessage";
import { SubmitButton } from "@/components/blocks/SubmitButton";
import { Select } from "@/components/elements/Input";
import { EmployeeField } from "@/components/sections/EmployeeField";
import type { LicenseOptions, LicenseRow } from "@/lib/api";
import { useFormAction } from "@/lib/use-form-action";

export function AssignLicenseForm({ license, options }: { license: LicenseRow; options: LicenseOptions }) {
  const [state, onSubmit, pending] = useFormAction<FormState>(assignLicenseAction, {});
  const asset = license.target === "asset";
  if (license.target !== "employee" && options.candidates.length === 0) {
    return <p className="m-0 text-ink-muted">{asset ? "Tidak ada aset lain di unit ini yang bisa dipasangi." : "Tidak ada akun email aktif lain di unit ini. Tambahkan dulu di Database email."}</p>;
  }
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3 rounded-md border border-line-subtle p-4">
      <input type="hidden" name="id" value={license.id} />
      <div className="grid gap-4 md:grid-cols-2">
        {license.target === "employee" ? (
          <EmployeeField label="Karyawan" employees={options.employees} departments={options.departments} unitId={license.unitId} required />
        ) : (
          <FormField label={asset ? "Aset" : "Akun email"} hint={asset ? "Pilih dari aset yang sudah terdaftar." : "Pilih dari Database email."}>
            <Select name={asset ? "assetId" : "emailId"} defaultValue="" required>
              <option value="" disabled>{asset ? "Pilih aset" : "Pilih akun email"}</option>
              {options.candidates.map((c) => <option key={c.id} value={c.id}>{c.holder ? `${c.label} · ${c.holder}` : c.label}</option>)}
            </Select>
          </FormField>
        )}
      </div>
      {license.used >= license.seats && <p className="m-0 t-caption text-warning-fg">Semua lisensi yang dibeli sudah terpakai. Masih bisa dipasang, tapi akan tercatat kelebihan.</p>}
      <FormMessage state={state} />
      <SubmitButton pending={pending} pendingLabel="Memasang…" className="self-start">Pasang lisensi</SubmitButton>
    </form>
  );
}
