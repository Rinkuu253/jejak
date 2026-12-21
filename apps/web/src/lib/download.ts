import "server-only";
import { NextResponse } from "next/server";
import { apiFetch, selectedUnit } from "@/lib/api";

/** Streams a file the API builds (e.g. an Excel export), for the unit picked in the top bar. */
export async function proxyDownload(req: Request, path: string) {
  const res = await apiFetch(path, { query: { unitId: await selectedUnit() } });
  if (res.status === 401) return NextResponse.redirect(new URL("/login", req.url));
  if (!res.ok) return new NextResponse((await res.json().catch(() => null))?.message ?? "Gagal mengunduh", { status: res.status });
  const headers = new Headers();
  for (const h of ["content-type", "content-disposition"]) {
    const v = res.headers.get(h);
    if (v) headers.set(h, v);
  }
  return new NextResponse(res.body, { headers });
}
