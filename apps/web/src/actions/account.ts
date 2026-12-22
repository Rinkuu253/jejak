"use server";

import { cookies } from "next/headers";
import { apiWrite } from "@/lib/api";
import { clientIpHeaders } from "@/lib/client-ip";
import { cookieBase, SESSION_COOKIE } from "@/lib/cookies";

export interface PasswordState { error?: string; notice?: string; at?: number }

export async function changePasswordAction(_: PasswordState, form: FormData): Promise<PasswordState> {
  const next = String(form.get("newPassword") ?? "");
  if (next !== String(form.get("confirmPassword") ?? "")) return { error: "Konfirmasi password baru tidak sama.", at: Date.now() };
  const res = await apiWrite<{ token: string }>(
    "POST",
    "/auth/password",
    { currentPassword: String(form.get("currentPassword") ?? ""), newPassword: next },
    await clientIpHeaders(),
  );
  if (!res.ok) return { error: res.error, at: Date.now() };
  // Every older session has ended, this one included: go on with the new token (it lasts 12 hours).
  (await cookies()).set(SESSION_COOKIE, res.data.token, { ...cookieBase, httpOnly: true, maxAge: 60 * 60 * 12 });
  return { notice: "Password berhasil diganti. Perangkat lain sudah dikeluarkan dan perlu masuk lagi.", at: Date.now() };
}
