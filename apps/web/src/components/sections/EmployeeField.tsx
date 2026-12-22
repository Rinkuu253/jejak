"use client";

import { useState } from "react";
import { FormField } from "@/components/blocks/FormField";
import { SuggestInput } from "@/components/elements/SuggestInput";
import type { EmployeeRef } from "@/lib/api";

const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
const about = (e: EmployeeRef) => [e.department, e.employeeNo && `NIK ${e.employeeNo}`].filter(Boolean).join(" · ") || "Belum ada departemen";

/**
 * A person in a form: pick an employee or type a name. The API (resolveEmployee) registers a name that is new in the
 * unit; the message under the field says beforehand which of the two will happen. Submits picName, employeeId and picDepartment.
 */
export function EmployeeField({ label, hint, employees, departments, unitId, current, value, onChange, placeholder = "Pilih atau ketik nama", required }: {
  label: string;
  hint?: string;
  employees: EmployeeRef[];
  departments: string[];
  /** Unit a new name is registered in; only its people match a typed name. */
  unitId: string;
  /** Already linked: keeps its id while the name is unchanged, also when inactive. */
  current?: { id: string; name: string };
  /** Controlled when given. */
  value?: string;
  onChange?: (name: string) => void;
  placeholder?: string;
  required?: boolean;
}) {
  const [own, setOwn] = useState(current?.name ?? "");
  const [pickedId, setPickedId] = useState("");
  const name = value ?? own;
  const key = norm(name);

  const kept = !pickedId && current && norm(current.name) === key ? current : undefined;
  const picked = employees.find((e) => e.id === pickedId);
  const matches = employees.filter((e) => e.unitId === unitId && norm(e.fullName) === key);
  const isNew = !!key && !kept && !picked && matches.length === 0;
  // The unit being filled in goes first.
  const sorted = [...employees.filter((e) => e.unitId === unitId), ...employees.filter((e) => e.unitId !== unitId)];

  const note = !key || kept
    ? hint
    : picked
      ? `Terdaftar: ${about(picked)}${picked.unitId !== unitId ? " · unit lain" : ""}`
      : matches.length === 1
        ? `Sudah terdaftar: ${about(matches[0]!)}. Kalau orangnya beda, tambahkan dulu di menu Karyawan.`
        : matches.length > 1
          ? `Ada ${matches.length} orang bernama ini. Pilih yang benar dari daftar.`
          : "Belum terdaftar. Akan didaftarkan sebagai karyawan baru saat disimpan.";

  return (
    <>
      <FormField label={label} hint={note}>
        <SuggestInput
          name="picName"
          value={name}
          onChange={(e) => {
            setPickedId("");
            setOwn(e.target.value);
            onChange?.(e.target.value);
          }}
          onPick={(o) => setPickedId(o.value)}
          options={sorted.map((e) => ({ value: e.id, label: e.fullName, text: e.fullName, hint: `${about(e)}${e.unitId !== unitId ? " · unit lain" : ""}` }))}
          placeholder={placeholder}
          maxLength={120}
          required={required}
        />
      </FormField>
      <input type="hidden" name="employeeId" value={pickedId || kept?.id || ""} />
      {isNew && (
        <FormField label="Departemen karyawan baru" hint="Boleh dilengkapi nanti di menu Karyawan.">
          <SuggestInput name="picDepartment" options={departments} placeholder="mis. Finance" maxLength={120} />
        </FormField>
      )}
    </>
  );
}
