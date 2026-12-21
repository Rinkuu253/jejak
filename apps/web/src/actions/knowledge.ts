"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { apiWrite } from "@/lib/api";

export interface KbState { error?: string; notice?: string; at?: number }

const str = (f: FormData, k: string) => {
  const v = f.get(k);
  return typeof v === "string" && v.trim() ? v.trim() : undefined;
};
const list = (f: FormData, k: string) => (str(f, k) ?? "").split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean);
const fail = (error: string): KbState => ({ error, at: Date.now() });

/** Creates a guide (no id) or publishes a new version of one and updates its details (with id). */
export async function saveArticleAction(_: KbState, f: FormData): Promise<KbState> {
  const id = str(f, "id");
  const meta = {
    title: str(f, "title"),
    kind: str(f, "kind"),
    checklistItemId: str(f, "checklistItemId") ?? null,
    assetGroups: list(f, "assetGroups"),
    tags: list(f, "tags").map((t) => t.toLowerCase()),
    aiUsable: f.get("aiUsable") === "on",
    reviewEveryMonths: Number(str(f, "reviewEveryMonths") ?? 12),
  };
  const version = {
    summary: str(f, "summary"),
    steps: f.getAll("step").map((s) => String(s)).filter((s) => s.trim()),
    passCriteria: str(f, "passCriteria") ?? null,
    failCriteria: str(f, "failCriteria") ?? null,
    failAction: str(f, "failAction") ?? null,
    defaultFollowUp: str(f, "defaultFollowUp") ?? null,
    estMinutes: str(f, "estMinutes") ? Number(str(f, "estMinutes")) : null,
    changeNote: str(f, "changeNote"),
  };

  if (!id) {
    const res = await apiWrite<{ id: string }>("POST", "/knowledge/articles", { ...meta, ...version });
    if (!res.ok) return fail(res.error);
    revalidatePath("/knowledge");
    redirect(`/knowledge/${res.data.id}`);
  }

  // Details first: their checks (one guide per checklist item) fail before anything is published.
  const saved = await apiWrite("PATCH", `/knowledge/articles/${id}`, meta);
  if (!saved.ok) return fail(saved.error);
  const published = await apiWrite("POST", `/knowledge/articles/${id}/versions`, version);
  if (!published.ok) return fail(published.error);
  revalidatePath("/knowledge");
  return { notice: "Panduan diterbitkan sebagai versi baru.", at: Date.now() };
}
