"use client";

import { useRouter } from "next/navigation";
import { useRef } from "react";
import { Input, Select } from "@/components/elements/Input";
import { FormField } from "@/components/blocks/FormField";

interface Props {
  values: { q?: string; group?: string; department?: string; location?: string; model?: string; status?: string; pageSize?: string };
  facets: { groups: string[]; departments: string[]; locations: string[] };
}

/** Plain GET form; selects submit on change so the list stays server-rendered. */
export function AssetFilters({ values, facets }: Props) {
  const form = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const submit = () => {
    const data = new FormData(form.current!);
    const qs = new URLSearchParams();
    for (const [k, v] of data.entries()) if (typeof v === "string" && v) qs.set(k, v);
    router.replace(`/assets${qs.size ? `?${qs}` : ""}`);
  };
  const select = (name: string, label: string, all: string, options: string[], value?: string) => (
    <FormField label={label} className="flex-[1_1_150px]">
      <Select name={name} defaultValue={value ?? ""} onChange={submit}>
        <option value="">{all}</option>
        {options.map((o) => (
          <option key={o} value={o}>{o}</option>
        ))}
      </Select>
    </FormField>
  );
  return (
    <form
      ref={form}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="flex flex-wrap items-end gap-3"
    >
      {values.status && <input type="hidden" name="status" value={values.status} />}
      {values.model && <input type="hidden" name="model" value={values.model} />}
      {values.pageSize && <input type="hidden" name="pageSize" value={values.pageSize} />}
      <FormField label="Cari" className="flex-[2_1_260px]">
        <Input type="search" name="q" defaultValue={values.q} placeholder="Nomor aset, deskripsi, nomor seri, pemakai…" />
      </FormField>
      {select("group", "Jenis", "Semua jenis", facets.groups, values.group)}
      {select("department", "Departemen", "Semua departemen", facets.departments, values.department)}
      {select("location", "Lokasi", "Semua lokasi", facets.locations, values.location)}
    </form>
  );
}
