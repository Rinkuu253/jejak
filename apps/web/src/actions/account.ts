"use server";

import { apiWrite } from "@/lib/api";

export interface PasswordState { error?: string; notice?: string; at?: number }

export async function changePasswordAction(_: PasswordState, form: FormData): Promise<PasswordState> {
  const next = String(form.get("newPassword") ?? "");
  if (next !== String(form.get("confirmPassword") ?? "")) return { error: "Konfirmasi password baru tidak sama.", at: Date.now() };
  const res = await apiWrite("POST", "/auth/password", { currentPassword: String(form.get("currentPassword") ?? ""), newPassword: next });
  if (!res.ok) return { error: res.error, at: Date.now() };
  return { notice: "Password berhasil diganti. Pakai password baru saat masuk berikutnya.", at: Date.now() };
}
