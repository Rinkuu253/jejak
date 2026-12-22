"use client";

import { useEffect, useState } from "react";
import { ActionLoader } from "@/components/blocks/ActionLoader";
import { Button } from "@/components/elements/Button";
import { Icon } from "@/components/elements/Icon";
// Loaded on every page so the browser's install event is not missed.
import "@/lib/app-install";
import { checkForUpdate, postponeUpdate, startDailyCheck, useAppUpdate } from "@/lib/app-update";

/** The reload itself is nearly instant. The loader stays at least this long so people notice the update (Mat, 22 Dec 2026). */
const MIN_LOADING = 15_000;
const DONE_VISIBLE = 10_000;
/** Holds the old version across the reload, to confirm the update on the new page. */
const UPDATED_FROM = "jejak-updated-from";

const CARD =
  "pointer-events-auto box-border flex w-full rounded-lg border border-line bg-card p-4 text-ink shadow-[0_8px_24px_rgb(0_0_0/0.18)] sm:w-[380px]";

/** Notice that a newer version is live. It never reloads by itself: someone may be filling in a form. */
export function AppUpdate() {
  const { available } = useAppUpdate();
  const [updating, setUpdating] = useState(false);
  const [failed, setFailed] = useState(false);
  const [done, setDone] = useState(false);
  useEffect(() => startDailyCheck(), []);
  useEffect(() => {
    const from = sessionStorage.getItem(UPDATED_FROM);
    sessionStorage.removeItem(UPDATED_FROM);
    if (from && from !== process.env.NEXT_PUBLIC_APP_VERSION) setDone(true);
  }, []);
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => setDone(false), DONE_VISIBLE);
    return () => clearTimeout(t);
  }, [done]);

  const update = async () => {
    setFailed(false);
    setUpdating(true);
    await new Promise((r) => setTimeout(r, MIN_LOADING));
    // Asked last, right before the reload: without a connection it would replace the page, and what was typed in it, with an error.
    if (await checkForUpdate()) {
      sessionStorage.setItem(UPDATED_FROM, process.env.NEXT_PUBLIC_APP_VERSION ?? "");
      return window.location.reload();
    }
    setUpdating(false);
    setFailed(true);
  };

  return (
    <>
      <div role="status" className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-end p-4">
        {available && !updating && (
          <div className={`${CARD} flex-col gap-3`}>
            <div className="flex flex-col gap-1">
              <span className="t-strong">Jejak versi baru sudah tersedia</span>
              <span className={failed ? "t-label text-danger-fg" : "t-label text-ink-muted"}>
                {failed ? "Server tidak bisa dihubungi. Coba lagi sebentar." : "Halaman akan dimuat ulang. Simpan dulu isian yang belum selesai."}
              </span>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={postponeUpdate}>Nanti</Button>
              <Button variant="primary" onClick={update}>Perbarui</Button>
            </div>
          </div>
        )}
        {done && !available && (
          <div className={`${CARD} items-center gap-3`}>
            <span className="text-success-fg"><Icon name="check" size={20} /></span>
            <span className="t-strong flex-1">Jejak sudah diperbarui ke versi terbaru</span>
            <Button variant="ghost" icon aria-label="Tutup" onClick={() => setDone(false)}><Icon name="close" /></Button>
          </div>
        )}
      </div>
      <ActionLoader show={updating} delay={0} message="Memperbarui Jejak…" />
    </>
  );
}
