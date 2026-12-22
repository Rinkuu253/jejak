"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { safeBack } from "@/lib/back";
import { apiFetch, apiWrite, selectedUnit } from "@/lib/api";

export interface PmState { error?: string; notice?: string; at?: number }

const str = (f: FormData, k: string) => {
  const v = f.get(k);
  return typeof v === "string" && v.trim() ? v.trim() : undefined;
};
const num = (f: FormData, k: string) => (str(f, k) ? Number(str(f, k)) : undefined);
const fail = (error: string): PmState => ({ error, at: Date.now() });
const detailPath = (id: string) => `/maintenance/${id}`;

async function write(method: "POST" | "PUT" | "PATCH" | "DELETE", path: string, body: unknown, revalidate: string): Promise<PmState> {
  const res = await apiWrite(method, path, body);
  if (!res.ok) return fail(res.error);
  revalidatePath(revalidate);
  return { at: Date.now() };
}

async function upload(path: string, body: FormData, revalidate: string): Promise<PmState & { data?: Record<string, unknown> }> {
  const res = await apiFetch(path, { method: "POST", body }).catch(() => null);
  if (!res) return fail("Server tidak bisa dihubungi. Coba lagi sebentar.");
  if (res.status === 401) redirect("/login");
  const data = await res.json().catch(() => null);
  if (!res.ok) return fail(data?.message ?? "Gagal mengupload");
  revalidatePath(revalidate);
  return { data, at: Date.now() };
}

export async function createCampaignAction(_: PmState, f: FormData): Promise<PmState> {
  const holidays = (str(f, "holidays") ?? "").split(/[\s,;]+/).filter(Boolean);
  const res = await apiWrite<{ id: string; generated: number }>("POST", "/pm/campaigns", {
    unitId: await selectedUnit(),
    name: str(f, "name"),
    startDate: str(f, "startDate"),
    endDate: str(f, "endDate"),
    windowDays: num(f, "windowDays"),
    maxRevisions: num(f, "maxRevisions"),
    intervalMonths: num(f, "intervalMonths"),
    perDay: num(f, "perDay"),
    holidays,
  });
  if (!res.ok) return fail(res.error);
  revalidatePath("/maintenance");
  redirect(`/maintenance?campaign=${res.data.id}&tab=all`);
}

export async function planAction(_: PmState, f: FormData): Promise<PmState> {
  const res = await apiWrite("PATCH", `/pm/schedules/${str(f, "id")}/plan`, {
    date: str(f, "date"),
    time: str(f, "time"),
    agreedWith: str(f, "agreedWith") ?? "",
    agreedVia: str(f, "agreedVia") ?? "",
    requestedBy: str(f, "requestedBy"),
    reason: str(f, "reason"),
    technicianId: str(f, "technicianId") ?? "",
  });
  if (!res.ok) return fail(res.error);
  revalidatePath("/maintenance", "layout");
  redirect(safeBack(str(f, "back"), "/maintenance"));
}

export async function startAction(_: PmState, f: FormData): Promise<PmState> {
  const id = str(f, "id")!;
  const r = await write("POST", `/pm/schedules/${id}/start`, {}, detailPath(id));
  if (r.error) return r;
  redirect(detailPath(id));
}

export async function resultAction(_: PmState, f: FormData): Promise<PmState> {
  const id = str(f, "id")!;
  return write("PUT", `/pm/schedules/${id}/results/${str(f, "itemId")}`, { result: str(f, "result"), note: str(f, "note") }, detailPath(id));
}

export async function reportAction(_: PmState, f: FormData): Promise<PmState> {
  const id = str(f, "id")!;
  const file = f.get("file");
  if (!(file instanceof File) || file.size === 0) return fail("Pilih file hasil alat PM dulu.");
  const body = new FormData();
  body.set("file", file);
  const r = await upload(`/pm/schedules/${id}/report`, body, detailPath(id));
  if (r.error) return r;
  return { notice: `${r.data?.mapped ?? 0} item terisi otomatis dari ${r.data?.total ?? 0} hasil pemeriksaan alat.`, at: Date.now() };
}

export async function addFindingAction(_: PmState, f: FormData): Promise<PmState> {
  const id = str(f, "id")!;
  return write("POST", `/pm/schedules/${id}/findings`, {
    itemId: str(f, "itemId"),
    description: str(f, "description"),
    followUp: str(f, "followUp"),
    actionTaken: str(f, "actionTaken"),
    partReplaced: str(f, "partReplaced"),
    ticketNo: str(f, "ticketNo"),
  }, detailPath(id));
}

export async function updateFindingAction(_: PmState, f: FormData): Promise<PmState> {
  const id = str(f, "id")!;
  return write("PATCH", `/pm/schedules/${id}/findings/${str(f, "findingId")}`, { followUp: str(f, "followUp") ?? "" }, detailPath(id));
}

export async function deleteFindingAction(_: PmState, f: FormData): Promise<PmState> {
  const id = str(f, "id")!;
  return write("DELETE", `/pm/schedules/${id}/findings/${str(f, "findingId")}`, undefined, detailPath(id));
}

export async function photoAction(_: PmState, f: FormData): Promise<PmState> {
  const id = str(f, "id")!;
  const photos = f.getAll("files").filter((x): x is File => x instanceof File && x.size > 0);
  if (!photos.length) return fail("Pilih foto dulu.");
  const body = new FormData();
  body.set("stage", str(f, "stage") ?? "before");
  for (const p of photos) body.append("files", p);
  const r = await upload(`/pm/schedules/${id}/photos`, body, detailPath(id));
  return r.error ? r : { at: Date.now() };
}

export async function confirmAction(_: PmState, f: FormData): Promise<PmState> {
  const id = str(f, "id")!;
  const r = await write("POST", `/pm/schedules/${id}/confirm`, { name: str(f, "name") ?? "" }, detailPath(id));
  return r.error ? r : { notice: "Konfirmasi disimpan.", at: Date.now() };
}

export async function finishAction(_: PmState, f: FormData): Promise<PmState> {
  const id = str(f, "id")!;
  const res = await apiWrite<{ nextDueDate: string; reportNumber: string | null }>("POST", `/pm/schedules/${id}/finish`, { overallCondition: str(f, "overallCondition") });
  if (!res.ok) return fail(res.error);
  revalidatePath("/", "layout");
  return { notice: `PM selesai. Jadwal berikutnya sekitar ${res.data.nextDueDate}${res.data.reportNumber ? ` · laporan ${res.data.reportNumber} menunggu tanda tangan` : ""}.`, at: Date.now() };
}

export async function feedbackAction(_: PmState, f: FormData): Promise<PmState> {
  const id = str(f, "id")!;
  return write("POST", `/pm/schedules/${id}/feedback`, { articleId: str(f, "articleId"), versionId: str(f, "versionId"), helpful: str(f, "helpful") === "true" }, detailPath(id));
}

// ---------------------------------------------------------------- checklist templates

export async function createTemplateAction(_: PmState, f: FormData): Promise<PmState> {
  const name = str(f, "name");
  const assetGroup = str(f, "assetGroup") || undefined;
  const copyFromId = str(f, "copyFromId") || undefined;

  const res = await apiWrite<{ id: string }>("POST", "/pm/templates", { name, assetGroup, copyFromId });
  if (!res.ok) return fail(res.error);
  revalidatePath("/maintenance/templates");
  redirect(`/maintenance/templates?template=${res.data.id}`);
}

export async function updateTemplateAction(_: PmState, f: FormData): Promise<PmState> {
  const id = str(f, "id")!;
  const name = str(f, "name");
  const assetGroup = str(f, "assetGroup") ?? "";
  const isActive = f.get("isActive") !== null ? str(f, "isActive") === "true" : undefined;

  const res = await apiWrite("PATCH", `/pm/templates/${id}`, { name, assetGroup, isActive });
  if (!res.ok) return fail(res.error);
  revalidatePath("/maintenance/templates");
  return { notice: "Perubahan template disimpan.", at: Date.now() };
}

export async function deleteTemplateAction(_: PmState, f: FormData): Promise<PmState> {
  const id = str(f, "id")!;
  const res = await apiWrite<{ deleted: boolean; deactivated: boolean }>("DELETE", `/pm/templates/${id}`);
  if (!res.ok) return fail(res.error);
  revalidatePath("/maintenance/templates");
  redirect("/maintenance/templates");
}

export async function addTemplateItemAction(_: PmState, f: FormData): Promise<PmState> {
  const templateId = str(f, "templateId")!;
  const label = str(f, "label");
  const itemGroup = str(f, "itemGroup") || "Pemeriksaan Umum";
  const checkType = str(f, "checkType") === "auto" ? "auto" : "manual";
  const autoKey = num(f, "autoKey");

  const res = await apiWrite<{ id: string }>("POST", `/pm/templates/${templateId}/items`, {
    label,
    itemGroup,
    checkType,
    autoKey,
  });
  if (!res.ok) return fail(res.error);
  revalidatePath("/maintenance/templates");
  redirect(`/maintenance/templates?template=${templateId}`);
}

export async function updateTemplateItemAction(_: PmState, f: FormData): Promise<PmState> {
  const templateId = str(f, "templateId")!;
  const itemId = str(f, "itemId")!;
  const label = str(f, "label");
  const itemGroup = str(f, "itemGroup");
  const checkType = str(f, "checkType") === "auto" ? "auto" : "manual";
  const autoKey = f.has("autoKey") ? (str(f, "autoKey") ? Number(str(f, "autoKey")) : null) : undefined;
  const isActive = f.get("isActive") !== null ? str(f, "isActive") === "true" : undefined;

  const res = await apiWrite("PATCH", `/pm/templates/${templateId}/items/${itemId}`, {
    label,
    itemGroup,
    checkType,
    autoKey,
    isActive,
  });
  if (!res.ok) return fail(res.error);
  revalidatePath("/maintenance/templates");
  redirect(`/maintenance/templates?template=${templateId}`);
}

export async function deleteTemplateItemAction(_: PmState, f: FormData): Promise<PmState> {
  const templateId = str(f, "templateId")!;
  const itemId = str(f, "itemId")!;

  const res = await apiWrite<{ deleted?: boolean; deactivated?: boolean }>("DELETE", `/pm/templates/${templateId}/items/${itemId}`);
  if (!res.ok) return fail(res.error);
  revalidatePath("/maintenance/templates");
  return {
    notice: res.data?.deactivated
      ? "Item sudah dipakai di jadwal PM, jadi dinonaktifkan (tidak dihapus). Jadwal dan laporan lama tetap utuh."
      : "Item pemeriksaan dihapus.",
    at: Date.now(),
  };
}

export async function moveItemOrderAction(_: PmState, f: FormData): Promise<PmState> {
  const templateId = str(f, "templateId")!;
  const itemIdsStr = str(f, "itemIds");
  if (!itemIdsStr) return fail("Urutan item tidak valid");
  const itemIds = itemIdsStr.split(",").filter(Boolean);

  const res = await apiWrite("POST", `/pm/templates/${templateId}/reorder`, { itemIds });
  if (!res.ok) return fail(res.error);
  revalidatePath("/maintenance/templates");
  return { notice: "Urutan item diperbarui.", at: Date.now() };
}
