"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import type { Html5Qrcode } from "html5-qrcode";
import { Button } from "@/components/elements/Button";
import { Icon } from "@/components/elements/Icon";
import { Input } from "@/components/elements/Input";

interface Props {
  /** Id of a text input in the same form: the scanned number goes there and the form is submitted. Without it, the scan opens the asset page. */
  fillInputId?: string;
  /** Icon-only button for the topbar. */
  iconOnly?: boolean;
  label?: string;
  /** Full-width button, for phones. */
  block?: boolean;
}

/** Camera QR scanner. The QR holds the asset number (see the label PDF), so a scan is just a lookup. */
export function QrScanner({ fillInputId, iconOnly = false, label = "Scan QR", block = false }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [manual, setManual] = useState("");
  const regionId = `qr-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const done = useRef(false);

  const finish = useCallback(
    (text: string) => {
      const value = text.trim();
      if (!value || done.current) return;
      done.current = true;
      setOpen(false);
      const input = fillInputId ? (document.getElementById(fillInputId) as HTMLInputElement | null) : null;
      if (input?.form) {
        input.value = value;
        input.form.requestSubmit();
        return;
      }
      router.push(`/assets/${encodeURIComponent(value)}`);
    },
    [fillInputId, router],
  );

  useEffect(() => {
    if (!open) return;
    done.current = false;
    let cancelled = false;
    let scanner: Html5Qrcode | null = null;

    (async () => {
      try {
        const { Html5Qrcode } = await import("html5-qrcode");
        if (cancelled) return;
        scanner = new Html5Qrcode(regionId);
        await scanner.start({ facingMode: "environment" }, { fps: 10, qrbox: { width: 240, height: 240 } }, (text) => finish(text), () => {});
        if (cancelled) await scanner.stop().catch(() => {});
      } catch {
        if (!cancelled) setError("Kamera tidak bisa dibuka. Izinkan akses kamera, atau ketik nomor asetnya di bawah.");
      }
    })();

    return () => {
      cancelled = true;
      const s = scanner;
      if (s) {
        s.stop().catch(() => {}).finally(() => {
          try {
            s.clear();
          } catch {
            // the region may already be gone
          }
        });
      }
    };
  }, [open, regionId, finish]);

  const openScanner = () => {
    setError(null);
    setManual("");
    setOpen(true);
  };

  return (
    <>
      {iconOnly ? (
        <Button variant="ghost" icon aria-label="Scan QR" title="Scan QR aset" onClick={openScanner}>
          <Icon name="scan" />
        </Button>
      ) : (
        <Button block={block} onClick={openScanner}>
          <Icon name="scan" />
          {label}
        </Button>
      )}

      {/* Portal: this can sit inside a form (AssetPicker), and a dialog form can't be nested in it. */}
      {open && createPortal(
        <div role="dialog" aria-modal="true" aria-labelledby={`${regionId}-title`} className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4">
          <div className="flex w-full max-w-[420px] flex-col gap-4 rounded-lg border border-line bg-card p-5 shadow-xl">
            <div className="flex items-center justify-between gap-3">
              <h2 id={`${regionId}-title`} className="t-section m-0">Scan QR aset</h2>
              <Button variant="ghost" icon aria-label="Tutup" onClick={() => setOpen(false)}>
                <Icon name="close" />
              </Button>
            </div>
            <div id={regionId} className="min-h-[240px] overflow-hidden rounded-md bg-page" />
            {error && <p role="alert" className="m-0 rounded-md bg-danger-bg px-4 py-3 text-[14px] text-danger-fg">{error}</p>}
            <form
              className="flex items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                finish(manual);
              }}
            >
              <label className="flex flex-1 flex-col gap-1.5 text-[14px]">
                <span className="text-ink-muted">Atau ketik nomor aset</span>
                <Input value={manual} onChange={(e) => setManual(e.target.value)} placeholder="mis. ACM-IT8024-NBK002" />
              </label>
              <Button type="submit" variant="secondary" disabled={!manual.trim()}>
                Buka
              </Button>
            </form>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
