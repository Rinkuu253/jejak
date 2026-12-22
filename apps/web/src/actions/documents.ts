"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { safeBack } from "@/lib/back";
import { apiFetch, apiWrite, type ArchiveRow } from "@/lib/api";

export interface UploadState { error?: string }
export interface ArchiveState { rows?: ArchiveRow[]; dryRun?: boolean; error?: string }
export interface RuleState { error?: string }

const files = (form: FormData, field: string) => form.getAll(field).filter((f): f is File => f instanceof File && f.size > 0);

async function post(path: string, body: FormData) {
  const res = await apiFetch(path, { method: "POST", body }).catch(() => null);
  if (!res) return { error: "Server tidak bisa dihubungi. Coba lagi sebentar." } as const;
  if (res.status === 401) redirect("/login");
  const data = await res.json().catch(() => null);
  if (!res.ok) return { error: (data?.message as string) ?? "Gagal mengupload" } as const;
  return { data } as const;
}

export async function uploadScanAction(_: UploadState, form: FormData): Promise<UploadState> {
  const picked = files(form, "files");
  if (picked.length === 0) return { error: "Pilih file scan atau foto dokumen dulu." };
  const body = new FormData();
  for (const f of picked) body.append("files", f);
  const r = await post(`/documents/${encodeURIComponent(String(form.get("id")))}/scans`, body);
  if ("error" in r) return { error: r.error };
  revalidatePath("/", "layout");
  redirect(safeBack(form.get("back")?.toString(), "/documents"));
}

/** mode=check only reads the file names; mode=save uploads the ready ones. */
export async function archiveAction(_: ArchiveState, form: FormData): Promise<ArchiveState> {
  const picked = files(form, "files");
  if (picked.length === 0) return { error: "Pilih file arsip dulu." };
  const dryRun = form.get("mode") !== "save";
  const body = new FormData();
  for (const f of picked) body.append("files", f);
  body.set("dryRun", String(dryRun));
  const r = await post("/documents/archive", body);
  if ("error" in r) return { error: r.error };
  if (!dryRun) revalidatePath("/", "layout");
  return { rows: r.data as ArchiveRow[], dryRun };
}

export async function setRuleAction(_: RuleState, form: FormData): Promise<RuleState> {
  const res = await apiWrite("PATCH", `/documents/rules/${encodeURIComponent(String(form.get("eventType")))}`, { required: form.get("required") === "true" });
  if (!res.ok) return { error: res.error };
  revalidatePath("/documents");
  return {};
}
