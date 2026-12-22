"use client";

import { useMemo, useState } from "react";
import { createAuditAction, type AuditState } from "@/actions/audits";
import { Button } from "@/components/elements/Button";
import { Input, Radio, Select } from "@/components/elements/Input";
import { SuggestInput } from "@/components/elements/SuggestInput";
import { FormField, RequiredNote } from "@/components/blocks/FormField";
import { FormMessage } from "@/components/blocks/FormMessage";
import { SubmitButton } from "@/components/blocks/SubmitButton";
import type { AuditCandidate } from "@/lib/api";
import { useFormAction } from "@/lib/use-form-action";

/** Drawing thousands of rows at once freezes a phone. */
const ROWS = 100;

const distinct = (xs: (string | null)[]) => [...new Set(xs.filter((x): x is string => !!x))].sort((a, b) => a.localeCompare(b));

/**
 * "Semua aset" snapshots the whole unit. "Pilih aset" lets a big unit be split over several audits:
 * filter the list, tick what goes in, and only those become `pending` in the new audit.
 */
export function CreateAuditForm({ candidates, unitId, unitName }: { candidates: AuditCandidate[]; unitId: string; unitName: string }) {
  const [state, onSubmit, pending] = useFormAction<AuditState>(createAuditAction, {});
  const [scope, setScope] = useState<"all" | "pick">("pick");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [f, setF] = useState({ group: "", department: "", location: "", q: "" });

  const facets = useMemo(
    () => ({
      groups: distinct(candidates.map((c) => c.assetGroup)),
      departments: distinct(candidates.map((c) => c.picDepartment)),
      locations: distinct(candidates.map((c) => c.location)),
    }),
    [candidates],
  );

  const shown = useMemo(() => {
    const q = f.q.trim().toLowerCase();
    return candidates.filter(
      (c) =>
        (!f.group || c.assetGroup === f.group) &&
        (!f.department || c.picDepartment === f.department) &&
        (!f.location || c.location === f.location) &&
        (!q || [c.assetNumber, c.description, c.model, c.picName].some((v) => v?.toLowerCase().includes(q))),
    );
  }, [candidates, f]);

  const [limit, setLimit] = useState(ROWS);
  const shownPicked = shown.filter((c) => picked.has(c.id)).length;
  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const setShown = (on: boolean) =>
    setPicked((prev) => {
      const next = new Set(prev);
      for (const c of shown) {
        if (on) next.add(c.id);
        else next.delete(c.id);
      }
      return next;
    });
  const filter = (k: keyof typeof f) => (e: { target: { value: string } }) => {
    setF((prev) => ({ ...prev, [k]: e.target.value }));
    setLimit(ROWS);
  };

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <input type="hidden" name="unitId" value={unitId} />
      <p className="t-caption m-0 text-ink-muted">Unit: <strong className="text-ink">{unitName}</strong>. Ganti unit lewat pilihan di bagian atas.</p>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <FormField label="Nama audit">
          <Input name="title" required placeholder="mis. Audit Semester 1 · ACM · Gedung A" />
        </FormField>
        <FormField label="Lokasi" hint="Label saja, untuk membedakan audit di daftar.">
          <SuggestInput name="location" options={facets.locations} placeholder="Cari atau ketik, mis. Gedung A · Lt.2" />
        </FormField>
      </div>

      <fieldset className="m-0 flex flex-col gap-1 border-0 p-0">
        <legend className="mb-1 p-0 text-[13px] leading-[18px] font-medium">Aset yang diaudit</legend>
        <div className="flex flex-wrap gap-x-6">
          <Radio name="scope" value="pick" label="Pilih aset" checked={scope === "pick"} onChange={() => setScope("pick")} />
          <Radio name="scope" value="all" label={`Semua aset di unit (${candidates.length})`} checked={scope === "all"} onChange={() => setScope("all")} />
        </div>
      </fieldset>

      {scope === "pick" && (
        <div className="flex flex-col gap-3 rounded-lg border border-line-subtle p-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <FormField label="Grup aset">
              <Select value={f.group} onChange={filter("group")}>
                <option value="">Semua grup</option>
                {facets.groups.map((v) => <option key={v} value={v}>{v}</option>)}
              </Select>
            </FormField>
            <FormField label="Departemen pemakai">
              <Select value={f.department} onChange={filter("department")}>
                <option value="">Semua departemen</option>
                {facets.departments.map((v) => <option key={v} value={v}>{v}</option>)}
              </Select>
            </FormField>
            <FormField label="Lokasi aset">
              <Select value={f.location} onChange={filter("location")}>
                <option value="">Semua lokasi</option>
                {facets.locations.map((v) => <option key={v} value={v}>{v}</option>)}
              </Select>
            </FormField>
            <FormField label="Cari">
              <Input type="search" value={f.q} onChange={filter("q")} placeholder="Nomor, model, pemakai" />
            </FormField>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="t-caption text-ink-muted" aria-live="polite">
              <strong className="text-ink">{picked.size} aset dipilih</strong> · {shown.length} cocok, {shownPicked} di antaranya dipilih
            </span>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => setShown(true)} disabled={shown.length === 0 || shownPicked === shown.length}>Pilih semua yang cocok</Button>
              <Button onClick={() => setShown(false)} disabled={shownPicked === 0}>Batalkan yang cocok</Button>
            </div>
          </div>

          <div className="max-h-[420px] overflow-auto rounded-md border border-line-subtle">
            {shown.length === 0 ? (
              <p className="t-caption m-0 p-4 text-ink-muted">Tidak ada aset yang cocok dengan saringan.</p>
            ) : (
              <ul className="m-0 list-none p-0">
                {shown.slice(0, limit).map((c) => (
                  <li key={c.id} className="border-b border-line-subtle last:border-b-0">
                    <label className="flex cursor-pointer items-start gap-3 px-3 py-2 hover:bg-line-subtle/40">
                      <input type="checkbox" className="focus-ring m-0 mt-0.5 size-5 shrink-0 cursor-pointer accent-primary" checked={picked.has(c.id)} onChange={() => toggle(c.id)} />
                      <span className="flex min-w-0 flex-col">
                        <span className="t-id">{c.assetNumber}</span>
                        <span className="t-caption truncate text-ink-muted">
                          {[c.model ?? c.description, c.picName ?? "Di stok", c.location].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                    </label>
                  </li>
                ))}
                {shown.length > limit && (
                  <li className="p-3 text-center">
                    <Button onClick={() => setLimit(limit + ROWS)}>Tampilkan {Math.min(ROWS, shown.length - limit)} lagi ({limit} dari {shown.length})</Button>
                  </li>
                )}
              </ul>
            )}
          </div>
          {/* Ticked assets stay picked when a filter hides them, so they are sent from here, not from the list. */}
          {[...picked].map((id) => <input key={id} type="hidden" name="assetId" value={id} />)}
        </div>
      )}

      <FormMessage state={state} />
      <div className="flex flex-wrap items-center justify-end gap-3">
        <RequiredNote className="mr-auto" />
        <SubmitButton pending={pending} pendingLabel="Membuat…">
          {scope === "all" ? `Mulai audit (${candidates.length} aset)` : `Mulai audit (${picked.size} aset)`}
        </SubmitButton>
      </div>
    </form>
  );
}
