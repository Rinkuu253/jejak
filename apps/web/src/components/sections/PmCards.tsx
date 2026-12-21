"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { ActionLoader } from "@/components/blocks/ActionLoader";
import {
  addFindingAction,
  confirmAction,
  deleteFindingAction,
  finishAction,
  photoAction,
  reportAction,
  startAction,
  updateFindingAction,
  type PmState,
} from "@/actions/maintenance";
import { Button } from "@/components/elements/Button";
import { Card } from "@/components/elements/Card";
import { Chip } from "@/components/elements/Chip";
import { Icon } from "@/components/elements/Icon";
import { Input, Select, Textarea } from "@/components/elements/Input";
import { FormField } from "@/components/blocks/FormField";
import { FormMessage } from "@/components/blocks/FormMessage";
import { SubmitButton } from "@/components/blocks/SubmitButton";
import type { ChecklistItem, Finding, ScheduleDetail } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { FOLLOW_UP_LABEL, PM_CONDITION_LABEL } from "@/lib/labels";
import { useFormAction } from "@/lib/use-form-action";

const Head = ({ id, title, children }: { id: string; title: string; children?: React.ReactNode }) => (
  <div className="flex flex-wrap items-center justify-between gap-3">
    <h2 id={id} className="t-section m-0">{title}</h2>
    {children}
  </div>
);

/** Clears a form once its action reports success. */
function useResetOnSuccess(state: PmState) {
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.at && !state.error) form.current?.reset();
  }, [state]);
  return form;
}

// ---------------------------------------------------------------- header actions

export function StartButton({ id }: { id: string }) {
  const [state, onSubmit, pending] = useFormAction<PmState>(startAction, {});
  return (
    <form onSubmit={onSubmit} className="flex flex-col items-end gap-2">
      <input type="hidden" name="id" value={id} />
      <SubmitButton pending={pending} pendingLabel="Memulai…">Mulai PM</SubmitButton>
      {state.error && <span role="alert" className="t-label text-danger-fg">{state.error}</span>}
    </form>
  );
}

export function FinishForm({ id, todo }: { id: string; todo: number }) {
  const [open, setOpen] = useState(false);
  const [state, onSubmit, pending] = useFormAction<PmState>(finishAction, {});
  if (state.notice) return <p role="status" className="m-0 rounded-md bg-success-bg px-4 py-3 text-success-fg">{state.notice}</p>;
  if (!open) return <Button variant="primary" onClick={() => setOpen(true)}>Selesaikan PM</Button>;
  return (
    <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-3 rounded-lg border border-line bg-card p-3">
      <input type="hidden" name="id" value={id} />
      <FormField label="Kondisi akhir perangkat">
        <Select name="overallCondition" required defaultValue="">
          <option value="" disabled>Pilih kondisi</option>
          {Object.entries(PM_CONDITION_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </Select>
      </FormField>
      <Button onClick={() => setOpen(false)}>Batal</Button>
      <SubmitButton pending={pending} pendingLabel="Menyimpan…">Selesai</SubmitButton>
      {todo > 0 && <span className="t-label w-full text-warning-fg">{todo} item masih belum dicek.</span>}
      {state.error && <span role="alert" className="t-label w-full text-danger-fg">{state.error}</span>}
    </form>
  );
}

// ---------------------------------------------------------------- PM Toolkit report

export function ReportUpload({ id }: { id: string }) {
  const [state, onSubmit, pending] = useFormAction<PmState>(reportAction, {});
  const form = useResetOnSuccess(state);
  return (
    <form ref={form} onSubmit={onSubmit} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={id} />
      <div className="flex flex-wrap items-end gap-2">
        <Input name="file" type="file" accept=".json,application/json" required className="flex-[1_1_200px] pt-2.5" aria-label="File hasil alat PM" />
        <SubmitButton variant="secondary" pending={pending} pendingLabel="Membaca…">Upload</SubmitButton>
      </div>
      <FormMessage state={state} />
    </form>
  );
}

// ---------------------------------------------------------------- findings

export function FindingsCard({ id, items, findings, canWork }: { id: string; items: ChecklistItem[]; findings: Finding[]; canWork: boolean }) {
  const [adding, setAdding] = useState(false);
  const [state, onSubmit, pending] = useFormAction<PmState>(addFindingAction, {});
  const form = useResetOnSuccess(state);
  const [upd, runUpd] = useActionState<PmState, FormData>(updateFindingAction, {});
  const [del, runDel] = useActionState<PmState, FormData>(deleteFindingAction, {});
  const [, start] = useTransition();
  const send = (run: (f: FormData) => void, fields: Record<string, string>) => {
    const f = new FormData();
    f.set("id", id);
    for (const [k, v] of Object.entries(fields)) f.set(k, v);
    start(() => run(f));
  };
  useEffect(() => {
    if (state.at && !state.error) setAdding(false);
  }, [state]);
  const ngItems = items.filter((i) => i.result?.result === "ng");

  return (
    <Card as="section" aria-labelledby="h-find">
      <Head id="h-find" title="Temuan">
        {canWork && !adding && <Button variant="ghost" className="h-9" onClick={() => setAdding(true)}><Icon name="plus" />Tambah</Button>}
      </Head>
      {findings.length === 0 && !adding && <p className="t-label m-0 text-ink-muted">Belum ada temuan. Tambahkan untuk setiap item yang bermasalah.</p>}
      {[upd, del].map((s, i) => s.error && <p key={i} role="alert" className="t-label m-0 text-danger-fg">{s.error}</p>)}
      {findings.map((f) => (
        <div key={f.id} className="flex flex-col gap-2 rounded-md border border-line px-4 py-3">
          <div className="flex justify-between gap-2">
            <b>{f.description}</b>
            {f.followUp && <Chip tone={f.followUp === "handled" ? "success" : "warning"}>{FOLLOW_UP_LABEL[f.followUp]}</Chip>}
          </div>
          <span className="t-label text-ink-muted">
            {[f.itemLabel && `Item: ${f.itemLabel}`, f.actionTaken && `Tindakan: ${f.actionTaken}`, f.partReplaced && `Part: ${f.partReplaced}`, f.ticketNo && `Tiket ${f.ticketNo}`]
              .filter(Boolean)
              .join(" · ") || `Dicatat oleh ${f.createdByName ?? "—"}`}
          </span>
          {canWork && (
            <div className="flex flex-wrap items-end gap-2">
              <FormField label="Tindak lanjut" className="flex-[1_1_200px]">
                <Select value={f.followUp ?? ""} onChange={(e) => send(runUpd, { findingId: f.id, followUp: e.target.value })}>
                  <option value="">Belum ditentukan</option>
                  {Object.entries(FOLLOW_UP_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </Select>
              </FormField>
              <Button variant="ghost" className="text-danger-fg" onClick={() => confirm("Hapus temuan ini?") && send(runDel, { findingId: f.id })}>Hapus</Button>
            </div>
          )}
        </div>
      ))}
      {adding && (
        <form ref={form} onSubmit={onSubmit} className="flex flex-col gap-3 rounded-md border border-line-control p-3">
          <input type="hidden" name="id" value={id} />
          <FormField label="Item checklist">
            <Select name="itemId" defaultValue={ngItems[0]?.id ?? ""}>
              <option value="">Tidak terkait item tertentu</option>
              {items.map((i, n) => <option key={i.id} value={i.id}>{n + 1}. {i.label}{i.result?.result === "ng" ? " (bermasalah)" : ""}</option>)}
            </Select>
          </FormField>
          <FormField label="Temuan"><Input name="description" required placeholder="mis. Baterai tinggal 58%" /></FormField>
          <FormField label="Tindak lanjut">
            <Select name="followUp" defaultValue="">
              <option value="">Belum ditentukan</option>
              {Object.entries(FOLLOW_UP_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </Select>
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Tindakan (opsional)"><Input name="actionTaken" /></FormField>
            <FormField label="Part diganti (opsional)"><Input name="partReplaced" /></FormField>
          </div>
          <FormMessage state={state} />
          <div className="flex justify-end gap-2">
            <Button onClick={() => setAdding(false)}>Batal</Button>
            <SubmitButton pending={pending} pendingLabel="Menyimpan…">Simpan temuan</SubmitButton>
          </div>
        </form>
      )}
      <span className="t-caption text-ink-muted">Otomatis masuk ke ringkasan PM di riwayat aset.</span>
    </Card>
  );
}

// ---------------------------------------------------------------- photos

function PhotoUpload({ id, stage }: { id: string; stage: "before" | "after" }) {
  const [state, onSubmit, pending] = useFormAction<PmState>(photoAction, {});
  const form = useResetOnSuccess(state);
  return (
    <form ref={form} onSubmit={onSubmit} onChange={(e) => (e.currentTarget as HTMLFormElement).requestSubmit()} className="flex flex-col gap-1">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="stage" value={stage} />
      <ActionLoader show={pending} message="Mengupload foto…" />
      <label className="t-label inline-flex cursor-pointer items-center gap-1.5 text-primary">
        <Icon name="camera" />{pending ? "Mengupload…" : `Tambah foto ${stage === "before" ? "sebelum" : "sesudah"}`}
        <input name="files" type="file" accept="image/*" capture="environment" multiple className="sr-only" disabled={pending} />
      </label>
      {state.error && <span role="alert" className="t-label text-danger-fg">{state.error}</span>}
    </form>
  );
}

export function PhotosCard({ id, photos, canWork }: { id: string; photos: ScheduleDetail["photos"]; canWork: boolean }) {
  const col = (stage: "before" | "after") => {
    const list = photos.filter((p) => p.kind === (stage === "before" ? "pm_photo_before" : "pm_photo_after"));
    return (
      <div className="flex flex-col gap-2">
        <span className="t-caption text-ink-muted">{stage === "before" ? "Sebelum" : "Sesudah"}</span>
        {list.length === 0 && <div className="flex h-[120px] items-center justify-center rounded-md border border-dashed border-line-control bg-page text-[12px] text-ink-muted">Belum ada foto</div>}
        {list.map((p) => (
          <a key={p.id} href={`/api/files/${p.id}`} target="_blank" rel="noreferrer">
            {/* eslint-disable-next-line @next/next/no-img-element -- signed S3 URL behind a redirect */}
            <img src={`/api/files/${p.id}`} alt={`Foto ${stage === "before" ? "sebelum" : "sesudah"}: ${p.fileName}`} className="h-[120px] w-full rounded-md border border-line object-cover" />
          </a>
        ))}
        {canWork && <PhotoUpload id={id} stage={stage} />}
      </div>
    );
  };
  return (
    <Card as="section" aria-labelledby="h-photo">
      <Head id="h-photo" title="Foto" />
      <div className="grid grid-cols-2 gap-3">
        {col("before")}
        {col("after")}
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------- user confirmation

export function ConfirmCard({ id, picName, signedByName, signedAt, canWork }: { id: string; picName: string | null; signedByName: string | null; signedAt: string | null; canWork: boolean }) {
  const [state, onSubmit, pending] = useFormAction<PmState>(confirmAction, {});
  return (
    <Card as="section" aria-labelledby="h-sign">
      <Head id="h-sign" title="Konfirmasi pemakai">
        {signedByName ? <Chip tone="success">Sudah</Chip> : <Chip tone="neutral">Belum</Chip>}
      </Head>
      {signedByName && signedAt ? (
        <p className="t-label m-0">Dikonfirmasi oleh <b>{signedByName}</b> · {formatDateTime(signedAt)}</p>
      ) : (
        <p className="t-label m-0 text-ink-muted">Setelah tes fungsi, minta {picName ?? "pemakai"} memeriksa perangkatnya lalu catat namanya di sini.</p>
      )}
      {canWork && (
        <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="id" value={id} />
          <FormField label="Nama yang mengonfirmasi" className="flex-[1_1_200px]">
            <Input name="name" defaultValue={signedByName ?? picName ?? ""} />
          </FormField>
          <SubmitButton variant="secondary" pending={pending} pendingLabel="Menyimpan…">Simpan</SubmitButton>
        </form>
      )}
      <FormMessage state={state} />
    </Card>
  );
}
