"use client";

import { useState, useTransition } from "react";
import { revealKeyAction } from "@/actions/bitlocker";
import { CopyButton } from "@/components/blocks/CopyButton";
import { Button } from "@/components/elements/Button";
import { Icon } from "@/components/elements/Icon";

/** "Lihat key" button; the recovery key is only fetched on click and dropped again on hide. */
export function RevealKey({ id, label }: { id: string; label: string }) {
  const [key, setKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const show = () =>
    start(async () => {
      setError(null);
      const res = await revealKeyAction(id).catch(() => ({ error: "Key gagal dimuat. Coba lagi." }));
      if ("error" in res) setError(res.error);
      else setKey(res.recoveryKey);
    });

  if (key) {
    return (
      <span className="flex items-center gap-1">
        {/* Two rows of four groups, as Windows asks for them. */}
        <span className="t-id w-[240px]">{key}</span>
        <CopyButton value={key} label={`Salin recovery key ${label}`} />
        <Button variant="ghost" icon aria-label={`Sembunyikan recovery key ${label}`} title="Sembunyikan" onClick={() => setKey(null)}>
          <Icon name="eyeOff" />
        </Button>
      </span>
    );
  }
  return (
    <span className="flex items-center gap-3">
      <Button variant="ghost" className="-my-2 -ml-4" disabled={pending} aria-label={`Lihat recovery key ${label}`} onClick={show}>
        <Icon name="eye" /> {pending ? "Memuat…" : "Lihat key"}
      </Button>
      {error && <span role="alert" className="t-caption text-danger-fg">{error}</span>}
    </span>
  );
}
