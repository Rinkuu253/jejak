"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { apiFetch } from "@/lib/api";
import { cookieBase, cookieClear, SESSION_COOKIE } from "@/lib/cookies";

/** `name` is set on success: the page plays its "tidy up" animation, then navigates. */
export interface LoginState { error?: string; name?: string; at?: number; identifier?: string }

export async function loginAction(_: LoginState, form: FormData): Promise<LoginState> {
  // Echoed back so the username survives React's form reset after a failed attempt.
  const identifier = String(form.get("identifier") ?? "");
  const res = await apiFetch("/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ identifier, password: form.get("password") ?? "" }),
  }).catch(() => null);
  // `at` makes every failed attempt a new state, so the page reacts to each one.
  if (!res) return { error: "Server tidak bisa dihubungi. Coba lagi sebentar.", at: Date.now(), identifier };
  const data = await res.json().catch(() => null);
  if (!res.ok) return { error: data?.message ?? "Gagal masuk", at: Date.now(), identifier };

  (await cookies()).set(SESSION_COOKIE, data.token, {
    ...cookieBase,
    httpOnly: true,
    // "Ingat saya" keeps the cookie for 30 days; otherwise it is a session cookie.
    ...(form.get("remember") ? { maxAge: 60 * 60 * 24 * 30 } : {}),
  });
  return { name: data.user.name };
}

export async function logoutAction() {
  (await cookies()).delete(cookieClear(SESSION_COOKIE));
  redirect("/login");
}
