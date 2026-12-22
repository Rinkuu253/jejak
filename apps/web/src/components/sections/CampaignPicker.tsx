"use client";

import { useRouter } from "next/navigation";
import { Select } from "@/components/elements/Input";

/** Switches the campaign shown on `path`. With `allLabel` there is also an "every campaign" choice. */
export function CampaignPicker({ campaigns, value, path = "/maintenance", allLabel }: { campaigns: { id: string; name: string }[]; value: string; path?: string; allLabel?: string }) {
  const router = useRouter();
  return (
    <Select aria-label="Kampanye" className="w-[240px]" value={value} onChange={(e) => router.push(e.target.value ? `${path}?campaign=${e.target.value}` : path)}>
      {allLabel && <option value="">{allLabel}</option>}
      {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
    </Select>
  );
}
