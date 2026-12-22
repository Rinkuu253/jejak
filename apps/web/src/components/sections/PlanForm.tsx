"use client";

import { useState } from "react";
import { planAction, type PmState } from "@/actions/maintenance";
import { ButtonLink } from "@/components/elements/Button";
import { Input, Select, Textarea } from "@/components/elements/Input";
import { SuggestInput } from "@/components/elements/SuggestInput";
import { FormField } from "@/components/blocks/FormField";
import { FormFooter } from "@/components/blocks/FormSection";
import { FormMessage } from "@/components/blocks/FormMessage";
import { SubmitButton } from "@/components/blocks/SubmitButton";
import type { EmployeeOption, Person, ScheduleDetail } from "@/lib/api";
import { dateInputValue, formatDateTime, formatRange, timeInputValue } from "@/lib/format";
import { AGREED_VIA_LABEL, REQUESTED_BY_LABEL } from "@/lib/labels";
import { useFormAction } from "@/lib/use-form-action";

export function PlanForm({ schedule: s, technicians, people, backHref }: { schedule: ScheduleDetail; people: EmployeeOption[]; technicians: Person[]; backHref: string }) {
  const [state, onSubmit, pending] = useFormAction<PmState>(planAction, {});
  const atLimit = s.revisionCount >= s.maxRevisions;
  const lastAllowed = s.revisionCount + 1 >= s.maxRevisions;
  const escalated = s.revisions.some((r) => r.requestedBy === "escalation");
  const late = s.status === "overdue";
  // Late PMs may move to any working day from today on (the window stays, so it still counts as late).
  const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
  const allowed = (v: string) =>
    v === "it" ? true : v === "escalation" ? atLimit && !escalated : !atLimit && !escalated;
  const defaultRequester = escalated ? "it" : atLimit ? "escalation" : "user";
  const initial = { date: s.plannedAt ? dateInputValue(new Date(s.plannedAt)) : s.dueDate, time: s.plannedAt ? timeInputValue(s.plannedAt) : "09:00" };
  const [slot, setSlot] = useState(initial);
  const [requester, setRequester] = useState(defaultRequester);
  // Who asked and why only matter once an existing slot actually moves (same rules as planSchedule in the API).
  const moving = !!s.plannedAt && (slot.date !== initial.date || slot.time !== initial.time);
  const needsReason = late || requester === "it" || requester === "escalation" || lastAllowed;
  const needsApprover = moving && requester === "escalation";
  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={onSubmit} className="flex flex-col gap-5 rounded-lg border border-line bg-card p-6">
        <input type="hidden" name="id" value={s.id} />
        <input type="hidden" name="back" value={backHref} />
        <p className="t-label m-0 text-ink-muted">
          Catat tanggal yang sudah disepakati dengan atasan pemakai. Batas waktu: {formatRange(s.windowStart, s.windowEnd)}, hanya hari kerja.
        </p>
        {s.plannedAt && (atLimit || escalated) && (
          <div className="rounded-md bg-warning-bg px-4 py-3 text-warning-fg">
            {escalated
              ? "Tanggal final sudah ditetapkan lewat eskalasi. Hanya tim IT yang bisa memindahkannya, dengan alasan."
              : `Jadwal ini sudah diganti ${s.revisionCount} kali (batas ${s.maxRevisions}). Tetapkan tanggal final lewat eskalasi: isi "Disepakati dengan" dengan nama yang menyetujui (mis. manager) dan tulis alasannya.`}
          </div>
        )}
        {late && (
          <div className="rounded-md bg-warning-bg px-4 py-3 text-warning-fg">
            Batas waktu PM ini sudah lewat. Pindahkan ke hari kerja mulai hari ini dan tulis alasannya; PM tetap tercatat terlambat di laporan.
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Tanggal">
            <Input name="date" type="date" min={late ? today : s.windowStart} max={late ? undefined : s.windowEnd} value={slot.date} onChange={(e) => setSlot({ ...slot, date: e.target.value })} required />
          </FormField>
          <FormField label="Jam"><Input name="time" type="time" value={slot.time} onChange={(e) => setSlot({ ...slot, time: e.target.value })} required /></FormField>
        </div>
        <FormField label="Disepakati dengan" hint={needsApprover ? "Nama yang menyetujui tanggal final, mis. manager." : "Kosongkan kalau belum ada kesepakatan."}>
          <SuggestInput
            name="agreedWith"
            options={people.map((e) => ({ value: e.id, label: e.fullName, text: e.fullName, hint: e.department ?? undefined }))}
            defaultValue={s.agreedWith ?? ""}
            placeholder="Cari atau ketik nama atasan"
            required={needsApprover}
          />
        </FormField>
        <FormField label="Lewat">
          <Select name="agreedVia" defaultValue={s.agreedVia ?? "whatsapp"}>
            {Object.entries(AGREED_VIA_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
        </FormField>
        <FormField label="Teknisi">
          <Select name="technicianId" defaultValue={s.technicianId ?? ""}>
            <option value="">Belum ditentukan</option>
            {technicians.map((p) => <option key={p.id} value={p.id}>{p.fullName}</option>)}
          </Select>
        </FormField>
        {!s.plannedAt && late && (
          <FormField label="Alasan terlambat">
            <Textarea name="reason" className="min-h-[72px]" placeholder="mis. pemakai cuti panjang" required />
          </FormField>
        )}
        {moving && (
          <>
            <FormField label="Siapa yang minta ganti jadwal?">
              <Select name="requestedBy" value={requester} onChange={(e) => setRequester(e.target.value)}>
                {Object.entries(REQUESTED_BY_LABEL).map(([v, l]) => <option key={v} value={v} disabled={!allowed(v)}>{l}</option>)}
              </Select>
            </FormField>
            <FormField
              label="Alasan"
              hint={lastAllowed && !atLimit && (requester === "user" || requester === "no_show") ? "Ini penggantian terakhir yang diizinkan." : undefined}
            >
              <Textarea name="reason" className="min-h-[72px]" placeholder="mis. closing akhir bulan" required={needsReason} />
            </FormField>
          </>
        )}
        <FormMessage state={state} />
        <FormFooter>
          <ButtonLink href={backHref} scroll={false}>Batal</ButtonLink>
          <SubmitButton pending={pending} pendingLabel="Menyimpan…">Simpan jadwal</SubmitButton>
        </FormFooter>
      </form>

      {s.revisions.length > 0 && (
        <section className="flex flex-col gap-2 rounded-lg border border-line-subtle px-6 py-4">
          <span className="text-[12px] leading-4 font-semibold tracking-[0.06em] text-ink-muted">RIWAYAT JADWAL</span>
          {s.revisions.map((r) => (
            <span key={r.id} className="t-label">
              {r.oldAt ? `${formatDateTime(r.oldAt)} → ` : "Jadwal awal "}
              {formatDateTime(r.newAt)}
              {r.reason ? ` · ${r.reason}` : ""}
              {r.oldAt && <span className="text-ink-muted">{r.counted ? " · dihitung" : " · tidak dihitung"}</span>}
            </span>
          ))}
        </section>
      )}
    </div>
  );
}
