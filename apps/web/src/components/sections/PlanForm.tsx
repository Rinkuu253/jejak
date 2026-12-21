"use client";

import { planAction, type PmState } from "@/actions/maintenance";
import { ButtonLink } from "@/components/elements/Button";
import { Input, Select, Textarea } from "@/components/elements/Input";
import { FormField } from "@/components/blocks/FormField";
import { FormFooter } from "@/components/blocks/FormSection";
import { FormMessage } from "@/components/blocks/FormMessage";
import { SubmitButton } from "@/components/blocks/SubmitButton";
import type { Person, ScheduleDetail } from "@/lib/api";
import { dateInputValue, formatDateTime, formatRange, timeInputValue } from "@/lib/format";
import { AGREED_VIA_LABEL, REQUESTED_BY_LABEL } from "@/lib/labels";
import { useFormAction } from "@/lib/use-form-action";

export function PlanForm({ schedule: s, technicians, backHref }: { schedule: ScheduleDetail; technicians: Person[]; backHref: string }) {
  const [state, onSubmit, pending] = useFormAction<PmState>(planAction, {});
  const atLimit = s.revisionCount >= s.maxRevisions;
  const lastAllowed = s.revisionCount + 1 >= s.maxRevisions;
  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={onSubmit} className="flex flex-col gap-5 rounded-lg border border-line bg-card p-6">
        <input type="hidden" name="id" value={s.id} />
        <input type="hidden" name="back" value={backHref} />
        <p className="t-label m-0 text-ink-muted">
          Catat tanggal yang sudah disepakati dengan atasan pemakai. Batas waktu: {formatRange(s.windowStart, s.windowEnd)}, hanya hari kerja.
        </p>
        {s.plannedAt && atLimit && (
          <div className="rounded-md bg-warning-bg px-4 py-3 text-warning-fg">
            Jadwal ini sudah diganti {s.revisionCount} kali (batas {s.maxRevisions}). Penggantian berikutnya hanya bisa atas permintaan tim IT.
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Tanggal">
            <Input name="date" type="date" min={s.windowStart} max={s.windowEnd} defaultValue={s.plannedAt ? dateInputValue(new Date(s.plannedAt)) : s.dueDate} required />
          </FormField>
          <FormField label="Jam"><Input name="time" type="time" defaultValue={s.plannedAt ? timeInputValue(s.plannedAt) : "09:00"} required /></FormField>
        </div>
        <FormField label="Disepakati dengan" hint="Kosongkan kalau belum ada kesepakatan.">
          <Input name="agreedWith" defaultValue={s.agreedWith ?? ""} placeholder="Nama atasan pemakai" />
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
        {s.plannedAt && (
          <>
            <FormField label="Kalau ganti jadwal, siapa yang minta?">
              <Select name="requestedBy" defaultValue={atLimit ? "it" : "user"}>
                {Object.entries(REQUESTED_BY_LABEL).map(([v, l]) => <option key={v} value={v} disabled={atLimit && v !== "it"}>{l}</option>)}
              </Select>
            </FormField>
            <FormField label="Alasan" hint={lastAllowed ? "Wajib: ini penggantian terakhir yang diizinkan." : undefined}>
              <Textarea name="reason" className="min-h-[72px]" placeholder="mis. closing akhir bulan" />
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
