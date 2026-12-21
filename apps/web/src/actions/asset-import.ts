"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { apiFetch, selectedUnit, type ImportReport } from "@/lib/api";

export interface ImportState { report?: ImportReport; error?: string; fileName?: string }

/** mode=check runs the import and rolls it back; mode=import saves it. */
export async function importAssetsAction(_: ImportState, form: FormData): Promise<ImportState> {
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Pilih file Excel (.xlsx) dulu." };
  const body = new FormData();
  body.set("file", file);
  body.set("dryRun", form.get("mode") === "import" ? "false" : "true");
  const unitId = await selectedUnit();
  if (unitId) body.set("unitId", unitId);

  const res = await apiFetch("/assets/import", { method: "POST", body }).catch(() => null);
  if (!res) return { error: "Server tidak bisa dihubungi. Coba lagi sebentar.", fileName: file.name };
  if (res.status === 401) redirect("/login");
  const data = await res.json().catch(() => null);
  if (!res.ok) return { error: data?.message ?? "Gagal membaca file", fileName: file.name };
  if (!data.dryRun) revalidatePath("/", "layout");
  return { report: data as ImportReport, fileName: file.name };
}
