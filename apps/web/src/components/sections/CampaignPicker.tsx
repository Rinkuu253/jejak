"use client";

import { useRouter } from "next/navigation";
import { Select } from "@/components/elements/Input";
import type { Campaign } from "@/lib/api";

export function CampaignPicker({ campaigns, value }: { campaigns: Campaign[]; value: string }) {
  const router = useRouter();
  return (
    <label>
      <span className="sr-only">Kampanye</span>
      <Select className="min-w-[220px]" value={value} onChange={(e) => router.push(`/maintenance?campaign=${e.target.value}`)}>
        {campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </Select>
    </label>
  );
}
