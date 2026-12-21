import { NextResponse } from "next/server";
import { apiFetch } from "@/lib/api";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const res = await apiFetch(`/pm/schedules/${encodeURIComponent(id)}/pdf`);
  if (res.status === 401) return NextResponse.redirect(new URL("/login", req.url));
  if (!res.ok) {
    const msg = (await res.json().catch(() => null))?.message ?? "Gagal membuat PDF laporan PM";
    return new NextResponse(msg, { status: res.status });
  }

  const headers = new Headers();
  for (const h of ["content-type", "content-disposition"]) {
    const v = res.headers.get(h);
    if (v) headers.set(h, v);
  }
  return new NextResponse(res.body, { headers });
}
