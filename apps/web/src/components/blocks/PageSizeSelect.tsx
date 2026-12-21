"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

export function PageSizeSelect({ value, options = [10, 25, 50] }: { value: number; options?: number[] }) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  return (
    <label className="t-label flex items-center gap-2 text-ink-muted">
      Baris per halaman
      <select
        className="focus-ring box-border h-9 w-[84px] rounded-md border border-line-control bg-card px-2 text-[14px] text-ink"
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
      </select>
    </label>
  );
}
