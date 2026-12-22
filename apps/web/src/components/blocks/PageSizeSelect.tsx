"use client";

import { Select } from "@/components/elements/Input";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

export function PageSizeSelect({ value, options = [10, 25, 50] }: { value: number; options?: number[] }) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  return (
    <div className="t-label flex items-center gap-2 text-ink-muted">
      Baris per halaman
      <Select
        compact
        className="w-[76px]"
        aria-label="Baris per halaman"
        value={value}
        onChange={(e) => {
          const qs = new URLSearchParams(params);
          qs.set("pageSize", e.target.value);
          qs.delete("page");
          router.replace(`${path}?${qs}`);
        }}
      >
        {options.map((o) => (
          <option key={o} value={o}>{o}</option>
        ))}
      </Select>
    </div>
  );
}
