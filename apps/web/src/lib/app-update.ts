"use client";

import { useSyncExternalStore } from "react";

/**
 * Looks once a day whether a newer build is live. The clock starts when the page loads: pages always come from the
 * server, so a page that was just opened is the newest one. Nothing reloads by itself, the user decides when.
 */
const DAY = 24 * 60 * 60 * 1000;
const TICK = 15 * 60 * 1000;

interface UpdateState { available: boolean; checkedAt: number; busy: boolean }

const initial: UpdateState = { available: false, checkedAt: 0, busy: false };
let state = initial;
const listeners = new Set<() => void>();

function set(patch: Partial<UpdateState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

/** false = the server could not be asked; the daily check then tries again at the next tick. */
export async function checkForUpdate(): Promise<boolean> {
  if (state.busy) return true;
  set({ busy: true });
  try {
    const res = await fetch("/api/version", { cache: "no-store", signal: AbortSignal.timeout(10_000) });
    const { version } = (await res.json()) as { version?: string };
    if (!res.ok || !version) throw new Error("no version");
    set({ available: version !== process.env.NEXT_PUBLIC_APP_VERSION, checkedAt: Date.now() });
    return true;
  } catch {
    return false;
  } finally {
    set({ busy: false });
  }
}

/** Hides the notice until the next daily check. */
export const postponeUpdate = () => set({ available: false, checkedAt: Date.now() });

export function startDailyCheck() {
  if (!state.checkedAt) set({ checkedAt: Date.now() });
  const tick = () => {
    if (document.visibilityState === "visible" && !state.available && Date.now() - state.checkedAt >= DAY) void checkForUpdate();
  };
  // The timer sleeps with the laptop or the phone, so coming back to the app counts as a tick too.
  const timer = setInterval(tick, TICK);
  document.addEventListener("visibilitychange", tick);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", tick);
  };
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export const useAppUpdate = () => useSyncExternalStore(subscribe, () => state, () => initial);
