"use client";

import { useState, type ReactNode } from "react";
import { FormField } from "@/components/blocks/FormField";
import { SuggestInput } from "@/components/elements/SuggestInput";
import { Chip } from "@/components/elements/Chip";
import type { EmployeeOption } from "@/lib/api";

const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
const NEW = "new";
const about = (e: EmployeeOption) => [e.department ?? "Belum ada departemen", e.employeeNo && `NIK ${e.employeeNo}`].filter(Boolean).join(" · ");
const holding = ({ holding: [first, ...more] }: EmployeeOption) => first && `Memegang ${first}${more.length ? ` +${more.length}` : ""}`;
const status = (chip: ReactNode, text: string) => <span className="mt-0.5 flex flex-wrap items-center gap-1.5">{chip}<span>{text}</span></span>;

/**
 * A person in a form: search the employees or just type a name. The API (resolveEmployee) registers a name that is new in the
 * unit; the message under the field says beforehand which of the two will happen. Submits picName, employeeId and picDepartment.
 */
export function EmployeeField({ label, hint, employees, departments, unitId, current, value, onChange, placeholder = "Cari atau ketik nama", required }: {
  label: string;
  hint?: string;
  employees: EmployeeOption[];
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
  // A name counts as new once the user is done with the list, not at every letter while searching.
  const [settled, setSettled] = useState(false);
  const name = value ?? own;
  const key = norm(name);

  const kept = !pickedId && current && norm(current.name) === key ? current : undefined;
  const picked = employees.find((e) => e.id === pickedId);
  const matches = employees.filter((e) => e.unitId === unitId && norm(e.fullName) === key);
  const isNew = !!key && !kept && !picked && matches.length === 0;
  const showNew = isNew && settled;
  // The unit being filled in goes first.
  const sorted = [...employees.filter((e) => e.unitId === unitId), ...employees.filter((e) => e.unitId !== unitId)];

  const found = <Chip tone="success">Terdaftar</Chip>;
  const note = !key || kept
    ? hint
    : picked
      ? status(found, [about(picked), picked.unitId !== unitId && `unit ${picked.unitCode}`].filter(Boolean).join(" · "))
      : matches.length === 1
        ? status(found, `${about(matches[0]!)}. Kalau orangnya beda, tambahkan dulu di menu Karyawan.`)
        : matches.length > 1
          ? status(<Chip tone="warning">Pilih dulu</Chip>, `Ada ${matches.length} orang bernama ini. Pilih yang benar dari daftar.`)
          : showNew
            ? status(<Chip tone="accent">Karyawan baru</Chip>, "Otomatis didaftarkan saat disimpan.")
            : hint;

  return (
    <>
      <FormField label={label} hint={note}>
        <SuggestInput
          name="picName"
          value={name}
          onChange={(e) => {
            if (!isNew) setSettled(false);
            setPickedId("");
            setOwn(e.target.value);
            onChange?.(e.target.value);
          }}
          onPick={(o) => setPickedId(o.value === NEW ? "" : o.value)}
          onClose={() => setSettled(true)}
          options={sorted.map((e) => ({
            value: e.id,
            label: e.fullName,
            text: e.fullName,
            hint: [about(e), holding(e)].filter(Boolean).join(" · "),
            group: e.unitId === unitId ? undefined : `Unit lain (${e.unitCode})`,
          }))}
          search={{
            empty: employees.length ? "Tidak ada nama yang cocok." : "Belum ada karyawan. Ketik namanya, nanti otomatis didaftarkan.",
            selected: pickedId || kept?.id || (matches.length === 1 ? matches[0]!.id : undefined),
            extra: isNew ? { value: NEW, label: `Tambah "${name.trim()}" sebagai karyawan baru`, text: name, icon: "plus" } : undefined,
          }}
          placeholder={placeholder}
          maxLength={120}
          required={required}
        />
      </FormField>
      <input type="hidden" name="employeeId" value={pickedId || kept?.id || ""} />
      {showNew && (
        <FormField label="Departemen karyawan baru" hint="Boleh dilengkapi nanti di menu Karyawan.">
          <SuggestInput name="picDepartment" options={departments} placeholder="mis. Finance" maxLength={120} />
        </FormField>
      )}
    </>
  );
}
