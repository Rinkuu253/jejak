"use client";

import { useState } from "react";
import { Button } from "@/components/elements/Button";
import { Card } from "@/components/elements/Card";
import { installApp, useInstallState, type InstallState } from "@/lib/app-install";
import { checkForUpdate, useAppUpdate } from "@/lib/app-update";

const INSTALL_TEXT: Record<InstallState, string> = {
  unknown: "",
  installed: "Jejak sudah terpasang di perangkat ini.",
  ready: "Pasang Jejak supaya bisa dibuka langsung dari layar utama atau desktop.",
  manual: "Buka menu browser, lalu pilih “Instal aplikasi” atau “Tambahkan ke layar utama”. Di laptop, pakai Chrome atau Edge.",
  ios: "Buka Jejak di Safari, ketuk Bagikan, lalu pilih “Tambah ke Layar Utama”.",
};

/** Installing Jejak as an app, and checking for a new version without waiting for the daily check. */
export function AppCard() {
  const install = useInstallState();
  const { available, busy } = useAppUpdate();
  const [result, setResult] = useState<"ok" | "failed" | null>(null);

  return (
    <Card as="section" aria-labelledby="h-app" className="flex-[1_1_380px] gap-4">
      <h2 id="h-app" className="t-section m-0">Aplikasi</h2>
      <p className="t-label m-0 min-h-[18px]">{INSTALL_TEXT[install]}</p>
      {install === "ready" && <Button variant="primary" className="self-start" onClick={installApp}>Pasang aplikasi</Button>}
      <div className="flex flex-col gap-3 border-t border-line-subtle pt-4">
        <p className="t-label m-0 text-ink-muted">Versi baru dicek otomatis sekali sehari. Kamu yang menentukan kapan memperbarui.</p>
        <div className="flex flex-wrap items-center gap-3">
          <Button disabled={busy} onClick={async () => setResult((await checkForUpdate()) ? "ok" : "failed")}>{busy ? "Mengecek…" : "Cek versi baru"}</Button>
          <span role="status" className={result === "failed" ? "t-label text-danger-fg" : "t-label text-ink-muted"}>
            {!busy && result === "failed" && "Server tidak bisa dihubungi. Coba lagi sebentar."}
            {!busy && result === "ok" && (available ? "Ada versi baru." : "Jejak sudah versi terbaru.")}
          </span>
        </div>
      </div>
    </Card>
  );
}
