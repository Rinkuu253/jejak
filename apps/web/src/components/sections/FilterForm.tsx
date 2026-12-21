"use client";

import { useRouter } from "next/navigation";
import { useRef } from "react";
import { FormField } from "@/components/blocks/FormField";
import { Input, Select } from "@/components/elements/Input";

export type FilterField =
  | { kind: "search"; name: string; label: string; placeholder?: string; flex: string }
  | { kind: "select"; name: string; label: string; all: string; options: { value: string; label: string }[]; flex: string };

/** Generic GET filter bar; selects apply immediately, search on Enter. */
/** `hidden` values ride along on every submit (e.g. the active tab). */
export function FilterForm({ basePath, fields, values, hidden }: { basePath: string; fields: FilterField[]; values: Record<string, string | undefined>; hidden?: Record<string, string> }) {
  const form = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const submit = () => {
    const qs = new URLSearchParams();
    for (const [k, v] of new FormData(form.current!).entries()) if (typeof v === "string" && v) qs.set(k, v);
    router.replace(`${basePath}${qs.size ? `?${qs}` : ""}`);
  };
  return (
    <form ref={form} onSubmit={(e) => (e.preventDefault(), submit())} className="flex flex-wrap items-end gap-3">
      {Object.entries(hidden ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {fields.map((f) => (
        <FormField key={f.name} label={f.label} className={f.flex}>
          {f.kind === "search" ? (
            <Input type="search" name={f.name} defaultValue={values[f.name]} placeholder={f.placeholder} />
          ) : (
            <Select name={f.name} defaultValue={values[f.name] ?? ""} onChange={submit}>
              <option value="">{f.all}</option>
              {f.options.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </Select>
          )}
        </FormField>
      ))}
    </form>
  );
}
