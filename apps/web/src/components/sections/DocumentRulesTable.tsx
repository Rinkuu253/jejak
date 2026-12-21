"use client";

import { useActionState, useTransition } from "react";
import { ActionLoader } from "@/components/blocks/ActionLoader";
import { setRuleAction, type RuleState } from "@/actions/documents";
import { TD, TH } from "@/components/sections/AssetTable";
import type { DocumentRule } from "@/lib/api";
import { EVENT_META } from "@/lib/labels";

export function DocumentRulesTable({ rules, canEdit }: { rules: DocumentRule[]; canEdit: boolean }) {
  const [state, run] = useActionState<RuleState, FormData>(setRuleAction, {});
  const [pending, start] = useTransition();
  const toggle = (eventType: string, required: boolean) => {
    const f = new FormData();
    f.set("eventType", eventType);
    f.set("required", String(required));
    start(() => run(f));
  };
  return (
    <div className="flex flex-col gap-3">
      <ActionLoader show={pending} message="Menyimpan…" />
      <p className="m-0 text-ink-muted">Catatan yang dokumennya wajib tetap bisa disimpan, tapi ditandai &ldquo;Dokumen belum lengkap&rdquo; sampai scan-nya diupload.</p>
      {state.error && <p role="alert" className="m-0 rounded-md bg-danger-bg px-4 py-3 text-danger-fg">{state.error}</p>}
      <div className="overflow-x-auto rounded-lg border border-line bg-card">
        <table className="w-full min-w-[760px] border-collapse" aria-busy={pending || undefined}>
          <thead>
            <tr>
              {["Jenis catatan", "Dokumen", "Awalan nomor"].map((h) => <th key={h} scope="col" className={TH}>{h}</th>)}
              <th scope="col" className={`${TH} text-center`}>Wajib</th>
            </tr>
          </thead>
          <tbody>
            {rules.map((r) => (
              <tr key={r.eventType} className="group">
                <td className={`${TD} t-strong`}>{EVENT_META[r.eventType]?.label ?? r.eventType}</td>
                <td className={TD}>{r.label}</td>
                <td className={TD}><span className="t-id text-[13px]">{r.prefix}</span></td>
                <td className={`${TD} text-center`}>
                  <label className="inline-flex min-h-[var(--control-height)] cursor-pointer items-center justify-center">
                    <input
                      type="checkbox"
                      className="focus-ring size-5 cursor-pointer accent-primary"
                      checked={r.required}
                      disabled={!canEdit || pending}
                      onChange={(e) => toggle(r.eventType, e.target.checked)}
                    />
                    <span className="sr-only">Wajib untuk {EVENT_META[r.eventType]?.label ?? r.eventType}</span>
                  </label>
                </td>
              </tr>
            ))}
            <tr className="group">
              <td className={`${TD} t-strong`}>Perbaikan, pindah lokasi, upgrade</td>
              <td className={TD} colSpan={3}><span className="text-ink-muted">Tanpa berita acara; lampiran (nota servis dll.) boleh diupload saat mencatat.</span></td>
            </tr>
          </tbody>
        </table>
      </div>
      {!canEdit && <span className="t-caption text-ink-muted">Hanya role dengan akses semua unit dan hak &ldquo;Ubah&rdquo; di menu Dokumen yang bisa mengubah aturan ini.</span>}
    </div>
  );
}
