"use server";

import { api, ApiError } from "@/lib/api";

/** Fetches one recovery key when the user asks for it; the list page never contains any. */
export async function revealKeyAction(id: string): Promise<{ recoveryKey: string } | { error: string }> {
  try {
    return await api<{ recoveryKey: string }>(`/bitlocker/${encodeURIComponent(id)}/key`);
  } catch (e) {
    if (e instanceof ApiError) return { error: e.message };
    throw e;
  }
}
