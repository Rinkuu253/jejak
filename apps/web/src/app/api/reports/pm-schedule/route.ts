import { NextResponse } from "next/server";
import { apiFetch, selectedUnit } from "@/lib/api";

/** Excel sheet of one campaign's schedule, proxied from the API. */
export async function GET(req: Request) {
  const campaignId = new URL(req.url).searchParams.get("campaignId") ?? "";
  const res = await apiFetch("/reports/pm-schedule", { query: { campaignId, unitId: await selectedUnit() } });
  if (res.status === 401) return NextResponse.redirect(new URL("/login", req.url));
  if (!res.ok) {
    const msg = (await res.json().catch(() => null))?.message ?? "Gagal mengunduh jadwal";
    return new NextResponse(msg, { status: res.status });
  }
  const headers = new Headers();
  for (const h of ["content-type", "content-disposition"]) {
    const v = res.headers.get(h);
    if (v) headers.set(h, v);
  }
  return new NextResponse(res.body, { headers });
}
