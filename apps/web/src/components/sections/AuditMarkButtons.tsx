"use client";

import { useActionState, useTransition } from "react";
import { ActionLoader } from "@/components/blocks/ActionLoader";
import { markAuditAction, type AuditState } from "@/actions/audits";
import { Button } from "@/components/elements/Button";
import type { AuditResult } from "@/lib/api";

const OPTIONS: [AuditResult, string][] = [
  ["found", "Ditemukan"],
  ["wrong_location", "Beda lokasi"],
  ["missing", "Tidak ada"],
];

/** Row buttons: one tap records the result for this asset. */
export function AuditMarkButtons({ auditId, assetNumber, current, disabled }: { auditId: string; assetNumber: string; current: AuditResult; disabled: boolean }) {
  const [state, run] = useActionState<AuditState, FormData>(markAuditAction, {});
  const [pending, start] = useTransition();

  const mark = (result: AuditResult) => {
    const data = new FormData();
    data.set("id", auditId);
    data.set("assetNumber", assetNumber);
    data.set("result", result);
    start(() => run(data));
  };

  return (
    <div className="flex flex-col items-end gap-1">
      <ActionLoader show={pending} message="Mencatat…" />
      <div className="flex flex-wrap justify-end gap-1.5" role="group" aria-label={`Hasil untuk ${assetNumber}`}>
        {OPTIONS.map(([value, label]) => (
          <Button
            key={value}
            variant={current === value ? "primary" : "secondary"}
            className="h-9 px-3 text-[13px]"
            disabled={disabled || pending}
            aria-pressed={current === value}
            onClick={() => mark(value)}
          >
            {label}
          </Button>
        ))}
      </div>
      {state.error && <span role="alert" className="text-[12px] text-danger-fg">{state.error}</span>}
    </div>
  );
}
