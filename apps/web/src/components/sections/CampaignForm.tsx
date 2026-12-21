"use client";

import { createCampaignAction, type PmState } from "@/actions/maintenance";
import { ButtonLink } from "@/components/elements/Button";
import { Input, Textarea } from "@/components/elements/Input";
import { FormField } from "@/components/blocks/FormField";
import { FormFooter } from "@/components/blocks/FormSection";
import { FormMessage } from "@/components/blocks/FormMessage";
import { SubmitButton } from "@/components/blocks/SubmitButton";
import { useFormAction } from "@/lib/use-form-action";

export function CampaignForm({ backHref }: { backHref: string }) {
  const [state, onSubmit, pending] = useFormAction<PmState>(createCampaignAction, {});
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5 rounded-lg border border-line bg-card p-6">
      <p className="t-label m-0 text-ink-muted">
        Satu jadwal dibuat untuk setiap aset aktif di unit ini, dibagi ke hari kerja (Senin–Jumat, kecuali hari libur di bawah).
      </p>
      <FormField label="Nama kampanye"><Input name="name" placeholder="mis. PM 2027 · Q1" required /></FormField>
      <div className="grid grid-cols-2 gap-3">
        <FormField label="Mulai"><Input name="startDate" type="date" required /></FormField>
        <FormField label="Selesai"><Input name="endDate" type="date" required /></FormField>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <FormField label="Aset per hari" hint="Kapasitas tim IT per hari kerja."><Input name="perDay" type="number" min={1} max={200} defaultValue={10} required /></FormField>
        <FormField label="Batas waktu (hari)" hint="Boleh maju/mundur sekian hari."><Input name="windowDays" type="number" min={0} max={60} defaultValue={7} required /></FormField>
        <FormField label="Batas ganti jadwal" hint="Permintaan tim IT tidak dihitung."><Input name="maxRevisions" type="number" min={0} max={10} defaultValue={2} required /></FormField>
        <FormField label="Interval (bulan)" hint="Untuk jadwal PM berikutnya."><Input name="intervalMonths" type="number" min={1} max={36} defaultValue={12} required /></FormField>
      </div>
      <FormField label="Hari libur" hint="Satu tanggal per baris (YYYY-MM-DD). Tidak dipakai untuk jadwal.">
        <Textarea name="holidays" placeholder={"2027-01-01\n2027-02-17"} />
      </FormField>
      <FormMessage state={state} />
      <FormFooter>
        <ButtonLink href={backHref} scroll={false}>Batal</ButtonLink>
        <SubmitButton pending={pending} pendingLabel="Menyusun jadwal…">Buat dan susun jadwal</SubmitButton>
      </FormFooter>
    </form>
  );
}
