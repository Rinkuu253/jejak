"use client";

import { setAuditFinishedAction } from "@/actions/audits";
import { SubmitButton } from "@/components/blocks/SubmitButton";

export function FinishAuditForm({ id, finished, pending, primary }: { id: string; finished: boolean; pending: number; primary?: boolean }) {
  return (
    <form
      action={setAuditFinishedAction}
      onSubmit={(e) => {
        if (!finished && pending > 0 && !confirm(`${pending} aset belum dicek dan akan tetap tercatat "Belum dicek". Selesaikan audit sekarang?`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="finished" value={finished ? "false" : "true"} />
      <SubmitButton variant={primary ? "primary" : "secondary"} pendingLabel="Menyimpan…">{finished ? "Buka lagi" : "Selesaikan audit"}</SubmitButton>
    </form>
  );
}
