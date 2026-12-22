import { NextResponse } from "next/server";
import { apiFetch, selectedUnit, type Asset, type AssetSuggestion, type Page } from "@/lib/api";

/** Assets to suggest while typing in "Catat perubahan". */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q") ?? "";
  const res = await apiFetch("/assets", { query: { q, unitId: await selectedUnit(), pageSize: 20 } });
  if (!res.ok) return NextResponse.json([], { status: res.status });
  const { items } = (await res.json()) as Page<Asset>;
  return NextResponse.json(
    items.map((a): AssetSuggestion => ({ assetNumber: a.assetNumber, about: [a.model ?? a.description, a.picName ?? (a.status === "available" ? "Stok IT" : null)].filter(Boolean).join(" · ") })),
  );
}
