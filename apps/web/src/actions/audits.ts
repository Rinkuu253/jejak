"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { apiWrite } from "@/lib/api";

export interface AuditState { error?: string; notice?: string; at?: number }

const str = (f: FormData, k: string) => {
  const v = f.get(k);
  return typeof v === "string" && v.trim() ? v.trim() : undefined;
};
const fail = (error: string): AuditState => ({ error, at: Date.now() });

/** scope=pick sends only the ticked assets; scope=all leaves assetIds out so the API takes the whole unit. */
export async function createAuditAction(_: AuditState, f: FormData): Promise<AuditState> {
  const picked = f.get("scope") === "pick";
  const assetIds = f.getAll("assetId").map(String);
  if (picked && assetIds.length === 0) return fail("Centang minimal satu aset, atau pilih \"Semua aset\".");
  const res = await apiWrite<{ id: string }>("POST", "/audits", {
    title: str(f, "title"),
    location: str(f, "location") ?? null,
    assetIds: picked ? assetIds : undefined,
    unitId: str(f, "unitId"),
  });
  if (!res.ok) return fail(res.error);
  revalidatePath("/audits");
  redirect(`/audits/${res.data.id}`);
}

/** Records one result. Used by both the scanner (hidden field filled from the QR) and the row buttons. */
export async function markAuditAction(_: AuditState, f: FormData): Promise<AuditState> {
  const id = str(f, "id")!;
  const assetNumber = str(f, "assetNumber");
  const result = str(f, "result");
  if (!assetNumber) return fail("Pilih aset atau scan QR-nya dulu.");
  const res = await apiWrite<{ inAudit: boolean; assetNumber: string }>("POST", `/audits/${id}/scan`, {
    assetNumber,
    result,
    note: str(f, "note") ?? null,
  });
  if (!res.ok) return fail(res.error);
  revalidatePath(`/audits/${id}`);
  return {
    notice: res.data.inAudit ? `${res.data.assetNumber} dicatat.` : `${res.data.assetNumber} tidak ada di daftar awal audit. Sudah ditambahkan sebagai temuan.`,
    at: Date.now(),
  };
}

export async function setAuditFinishedAction(f: FormData): Promise<void> {
  const id = str(f, "id")!;
  const finished = str(f, "finished") === "true";
  const res = await apiWrite("POST", `/audits/${id}/${finished ? "finish" : "reopen"}`);
  if (!res.ok) return;
  revalidatePath(`/audits/${id}`);
  revalidatePath("/audits");
}
