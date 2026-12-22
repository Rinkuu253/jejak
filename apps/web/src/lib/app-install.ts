"use client";

import { useSyncExternalStore } from "react";

/** Chrome and Edge only; not in TypeScript's DOM types. */
interface InstallPromptEvent extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> }

/** `ready` = the browser can show its install dialog; `manual` = the user has to use the browser's own menu. */
export type InstallState = "unknown" | "installed" | "ready" | "manual" | "ios";

let promptEvent: InstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

// Registered as soon as this file loads: the browser fires the event once per page load, often on the login page.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    promptEvent = e as InstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    installed = true;
    promptEvent = null;
    notify();
  });
}

function current(): InstallState {
  if (installed || window.matchMedia("(display-mode: standalone)").matches) return "installed";
  if (promptEvent) return "ready";
  // iPadOS calls itself a Mac; the touch screen gives it away.
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  return ios ? "ios" : "manual";
}

export async function installApp() {
  const event = promptEvent;
  if (!event) return;
  await event.prompt();
  await event.userChoice;
  // An event can be used once; the browser sends a new one if the user said no.
  if (promptEvent === event) promptEvent = null;
  notify();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export const useInstallState = () => useSyncExternalStore<InstallState>(subscribe, current, () => "unknown");
