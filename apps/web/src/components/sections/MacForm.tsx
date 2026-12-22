"use client";

import { useState } from "react";
import { deleteMacAction, saveMacAction, type FormState } from "@/actions/master";
import { DeleteButton } from "@/components/blocks/DeleteButton";
import { FormField } from "@/components/blocks/FormField";
import { FormMessage } from "@/components/blocks/FormMessage";
import { FormFooter, FormSection } from "@/components/blocks/FormSection";
import { SubmitButton } from "@/components/blocks/SubmitButton";
import { ButtonLink } from "@/components/elements/Button";
import { SuggestInput } from "@/components/elements/SuggestInput";
import { Input, Select, Textarea } from "@/components/elements/Input";
import type { MacRow, NetworkHost, Unit } from "@/lib/api";
import { useFormAction } from "@/lib/use-form-action";

export function MacForm({ row, hosts, units, defaultUnitId, canEdit, canDelete }: {
  row?: MacRow;
  hosts: NetworkHost[];
  units: Unit[];
  defaultUnitId: string;
  canEdit: boolean;
  canDelete: boolean;
}) {
  const [state, onSubmit, pending] = useFormAction<FormState>(saveMacAction, {});
  const [unitId, setUnitId] = useState(defaultUnitId);
  // The next PM tool report would overwrite these.
  const fromPm = row?.source === "pm";
  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={onSubmit} className="flex flex-col gap-6 rounded-lg border border-line bg-card p-6">
        <fieldset disabled={!canEdit} className="m-0 flex flex-col gap-6 border-0 p-0">
          <FormSection title="Perangkat">
            {fromPm && <p className="m-0 text-ink-muted">Data ini dari alat PM dan diperbarui setiap kali laptopnya dicek. Yang bisa diubah hanya catatannya.</p>}
            <FormField label="Hostname" hint={fromPm ? undefined : "Kalau cocok dengan hostname atau nomor aset yang sudah terdaftar, MAC ini langsung tersambung ke asetnya."}>
              <SuggestInput
                name="host"
                options={hosts.filter((h) => h.unitId === unitId && h.hostname).map((h) => ({ value: h.hostname!, label: h.hostname!, hint: h.assetNumber }))}
                defaultValue={row?.hostname ?? row?.assetNumber ?? ""}
                placeholder="Cari atau ketik, mis. LAPTOP-IT01"
                required
                readOnly={fromPm}
              />
            </FormField>
            <FormField label="MAC address" hint={fromPm ? undefined : "Boleh pakai titik dua, strip, atau tanpa pemisah."}>
              <Input name="mac" defaultValue={row?.mac} placeholder="mis. 3C-52-82-AA-BB-01" required autoComplete="off" readOnly={fromPm} />
            </FormField>
            {units.length > 1 && !fromPm ? (
              <FormField label="Unit">
                <Select name="unitId" value={unitId} onChange={(e) => setUnitId(e.target.value)}>
                  {units.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.code})</option>)}
                </Select>
              </FormField>
            ) : (
              <input type="hidden" name="unitId" value={unitId} />
            )}
          </FormSection>
          <FormSection title="Detail">
            <FormField label="Kartu jaringan"><SuggestInput name="adapter" options={["Wi-Fi", "Ethernet", "Bluetooth"]} defaultValue={row?.adapter ?? ""} placeholder="Cari atau ketik, mis. Wi-Fi" readOnly={fromPm} /></FormField>
            <FormField label="IP"><Input name="ip" defaultValue={row?.lastIp ?? ""} placeholder="mis. 192.168.1.20" readOnly={fromPm} /></FormField>
            <FormField label="Catatan"><Textarea name="note" defaultValue={row?.note ?? ""} /></FormField>
          </FormSection>
          <input type="hidden" name="id" value={row?.id ?? ""} />
        </fieldset>
        <FormMessage state={state} />
        {canEdit && (
          <FormFooter>
            <ButtonLink href="/network">Batal</ButtonLink>
            <SubmitButton pending={pending} pendingLabel="Menyimpan…">{row ? "Simpan perubahan" : "Tambah MAC"}</SubmitButton>
          </FormFooter>
        )}
      </form>
      {row && canDelete && (
        <div className="flex flex-col gap-2 rounded-lg border border-line-subtle px-6 py-4">
          <DeleteButton
            action={deleteMacAction}
            id={row.id}
            back="/network"
            label="Hapus MAC"
            confirmText={`Hapus MAC ${row.mac}?${fromPm ? " MAC ini muncul lagi kalau laptopnya dicek ulang dengan alat PM." : ""}`}
          />
        </div>
      )}
    </div>
  );
}
