import { NextResponse } from "next/server";
import { apiFetch } from "@/lib/api";

/** Sticker sheet for one or more asset numbers (comma-separated), proxied from the API. */
export async function GET(req: Request) {
  const numbers = new URL(req.url).searchParams.get("numbers") ?? "";
  const res = await apiFetch("/assets/labels", { query: { numbers } });
  if (res.status === 401) return NextResponse.redirect(new URL("/login", req.url));
  if (!res.ok) {
    const msg = (await res.json().catch(() => null))?.message ?? "Gagal membuat label";
    return new NextResponse(msg, { status: res.status });
  }
  return new NextResponse(res.body, {
    headers: { "content-type": "application/pdf", "content-disposition": 'inline; filename="label-aset.pdf"' },
  });
}
