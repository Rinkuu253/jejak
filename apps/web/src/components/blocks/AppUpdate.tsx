"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/elements/Button";
// Loaded on every page so the browser's install event is not missed.
import "@/lib/app-install";
import { checkForUpdate, postponeUpdate, startDailyCheck, useAppUpdate } from "@/lib/app-update";

/** Notice that a newer version is live. It never reloads by itself: someone may be filling in a form. */
export function AppUpdate() {
  const { available } = useAppUpdate();
  const [reloading, setReloading] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => startDailyCheck(), []);

  const update = async () => {
    setFailed(false);
    setReloading(true);
    // Without a connection a reload would replace the page, and what was typed in it, with an error.
    if (await checkForUpdate()) return window.location.reload();
    setReloading(false);
    setFailed(true);
  };

  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-end p-4">
      {available && (
        <div className="pointer-events-auto box-border flex w-full flex-col gap-3 rounded-lg border border-line bg-card p-4 text-ink shadow-[0_8px_24px_rgb(0_0_0/0.18)] sm:w-[380px]">
          <div className="flex flex-col gap-1">
            <span className="t-strong">Jejak versi baru sudah tersedia</span>
            <span className={failed ? "t-label text-danger-fg" : "t-label text-ink-muted"}>
              {failed ? "Server tidak bisa dihubungi. Coba lagi sebentar." : "Halaman akan dimuat ulang. Simpan dulu isian yang belum selesai."}
            </span>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={postponeUpdate} disabled={reloading}>Nanti</Button>
            <Button variant="primary" onClick={update} disabled={reloading}>{reloading ? "Memperbarui…" : "Perbarui"}</Button>
          </div>
        </div>
      )}
    </div>
  );
}
