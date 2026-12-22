"use server";

import { redirect } from "next/navigation";
import { apiFetch } from "@/lib/api";
import { safeBack } from "@/lib/back";

export interface RecordEventState { error?: string; at?: number }

export async function recordEventAction(_: RecordEventState, form: FormData): Promise<RecordEventState> {
  // Empty strings / empty file inputs are dropped so optional API fields stay absent.
  const body = new FormData();
  for (const [k, v] of form.entries()) {
    if (k === "from") continue;
    if (typeof v === "string" ? v.trim() === "" : v.size === 0) continue;
    body.append(k, v);
  }
  const res = await apiFetch("/events", { method: "POST", body }).catch(() => null);
  if (!res) return { error: "Server tidak bisa dihubungi. Coba lagi sebentar.", at: Date.now() };
  if (res.status === 401) redirect("/login");
  const data = await res.json().catch(() => null);
  if (!res.ok) return { error: data?.message ?? "Gagal menyimpan perubahan", at: Date.now() };
  redirect(safeBack(form.get("from")?.toString(), `/assets/${encodeURIComponent(data.assetNumber)}?saved=${encodeURIComponent(String(form.get("type")))}`));
}
