import { NextResponse } from "next/server";
import { apiFetch } from "@/lib/api";

/** Auth-checks through the API (RLS + permission), then redirects to a short-lived signed S3 URL. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const res = await apiFetch(`/attachments/${encodeURIComponent(id)}/url`);
  if (res.status === 401) return NextResponse.redirect(new URL("/login", req.url));
  if (!res.ok) return new NextResponse("File tidak ditemukan", { status: res.status });
  const { url } = await res.json();
  return NextResponse.redirect(url);
}
