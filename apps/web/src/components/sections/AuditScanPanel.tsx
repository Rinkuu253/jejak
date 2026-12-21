"use client";

import { useActionState, useRef } from "react";
import { markAuditAction, type AuditState } from "@/actions/audits";
import { QrScanner } from "@/components/sections/QrScanner";

/** Scan a label: the QR fills the hidden field and submits; each scan records "found". */
export function AuditScanPanel({ auditId, disabled }: { auditId: string; disabled: boolean }) {
  const [state, run] = useActionState<AuditState, FormData>(markAuditAction, {});
  const fieldId = `audit-scan-${auditId}`;
  const formRef = useRef<HTMLFormElement>(null);

  return (
    <form
      ref={formRef}
      className="flex flex-col gap-2"
      action={(data) => {
        if (!disabled) run(data);
      }}
    >
      <input type="hidden" name="id" value={auditId} />
      <input type="hidden" name="result" value="found" />
      <input id={fieldId} type="hidden" name="assetNumber" />
      {!disabled && <QrScanner fillInputId={fieldId} label="Scan aset berikutnya" block />}
      {state.error && <p role="alert" className="m-0 rounded-md bg-danger-bg px-4 py-3 text-[14px] text-danger-fg">{state.error}</p>}
      {state.notice && <p role="status" className="m-0 rounded-md bg-success-bg px-4 py-3 text-[14px] text-success-fg">{state.notice}</p>}
    </form>
  );
}
