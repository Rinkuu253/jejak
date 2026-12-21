"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";

/** The animated Jejak mark, one GIF per theme. `dark` forces the dark one (for dark backgrounds). */
export function LoaderMark({ size = 96, dark, className }: { size?: number; dark?: boolean; className?: string }) {
  return (
    <span className={cn("inline-block shrink-0 overflow-hidden rounded-2xl", dark && "jj-loader-only-dark", className)} style={{ width: size, height: size }} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element -- animated GIF, must not be re-encoded */}
      <img src="/loader/jejak-loader.gif" alt="" width={size} height={size} className="jj-loader-light block" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/loader/jejak-loader-dark.gif" alt="" width={size} height={size} className="jj-loader-dark" />
    </span>
  );
}

/**
 * Keeps the loader GIF for the current theme loaded in the page (1px, invisible). Files in /public are re-checked
 * over the network every time, so without this the overlay would show an empty square on a slow connection.
 */
export function LoaderPreload() {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    const dark = document.documentElement.dataset.theme === "dark";
    setSrc(dark ? "/loader/jejak-loader-dark.gif" : "/loader/jejak-loader.gif");
  }, []);
  if (!src) return null;
  // eslint-disable-next-line @next/next/no-img-element -- animated GIF, must not be re-encoded
  return <img src={src} alt="" width={1} height={1} aria-hidden="true" className="pointer-events-none fixed top-0 left-0 opacity-0" />;
}

/**
 * Shown while an action is running (saving, deleting, uploading…), never while a page loads:
 * pages use skeletons. Appears only after a short delay so quick actions don't flash it.
 */
export function ActionLoader({ show, message = "Memproses…", delay = 250 }: { show: boolean; message?: string; delay?: number }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!show) {
      setVisible(false);
      return;
    }
    const t = setTimeout(() => setVisible(true), delay);
    return () => clearTimeout(t);
  }, [show, delay]);
  if (!visible || typeof document === "undefined") return null;
  return createPortal(
    <div role="status" aria-live="polite" className="fixed inset-0 z-[60] flex items-center justify-center bg-black/35">
      <div className="flex flex-col items-center gap-3 rounded-xl border border-line bg-card px-8 py-6 shadow-lg">
        <LoaderMark size={96} />
        <span className="t-label text-ink-muted">{message}</span>
      </div>
    </div>,
    document.body,
  );
}
