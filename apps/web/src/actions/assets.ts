"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/actions/master";
import { apiWrite } from "@/lib/api";
import { ASSET_FIELD_KEYS } from "@/lib/asset-fields";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** Creates one asset from the "Tambah aset" page, then opens it. */
export async function createAssetAction(_: FormState, f: FormData): Promise<FormState> {
  const res = await apiWrite<{ assetNumber: string }>("POST", "/assets", {
    fields: Object.fromEntries(ASSET_FIELD_KEYS.map((k) => [k, str(f, k)]).filter(([, v]) => v)),
    unitId: str(f, "unitId") || undefined,
    picName: str(f, "picName") || undefined,
    employeeId: str(f, "employeeId") || undefined,
    picDepartment: str(f, "picDepartment") || undefined,
    location: str(f, "location") || undefined,
    condition: str(f, "condition") || undefined,
    accessories: str(f, "accessories") || undefined,
  });
  if (!res.ok) return { error: res.error };
  revalidatePath("/", "layout");
  redirect(`/assets/${encodeURIComponent(res.data.assetNumber)}?saved=register`);
}

/** Saves the master fields from the "Ubah data" page. Blank fields are sent too, so clearing a field works. */
export async function updateAssetAction(_: FormState, f: FormData): Promise<FormState> {
  const number = str(f, "assetNumber");
  const res = await apiWrite<{ assetNumber: string }>("PATCH", `/assets/${encodeURIComponent(number)}`, {
    // asset_number is only on the form for a temporary number; the API renames the asset when it differs.
    fields: Object.fromEntries(ASSET_FIELD_KEYS.filter((k) => k !== "asset_number" || f.has(k)).map((k) => [k, str(f, k)])),
  });
  if (!res.ok) return { error: res.error };
  revalidatePath("/", "layout");
  redirect(`/assets/${encodeURIComponent(res.data.assetNumber)}?tab=spec`);
}
