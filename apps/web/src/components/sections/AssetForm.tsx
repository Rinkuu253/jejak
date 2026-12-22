"use client";

import { useState } from "react";
import { createAssetAction, updateAssetAction } from "@/actions/assets";
import type { FormState } from "@/actions/master";
import { ButtonLink } from "@/components/elements/Button";
import { Input, Select, Textarea } from "@/components/elements/Input";
import { FormField } from "@/components/blocks/FormField";
import { FormFooter, FormSection } from "@/components/blocks/FormSection";
import { FormMessage } from "@/components/blocks/FormMessage";
import { SubmitButton } from "@/components/blocks/SubmitButton";
import type { Person, Unit } from "@/lib/api";
import { ASSET_FIELD_GROUPS, isTemporaryAssetNumber } from "@/lib/asset-fields";
import { CONDITION_LABEL, type AssetCondition } from "@/lib/labels";
import { useFormAction } from "@/lib/use-form-action";

export interface AssetOptions { people: Person[]; groups: string[]; departments: string[]; locations: string[]; laptopModels: { brand: string; name: string }[] }

const GRID = "grid grid-cols-1 gap-4 md:grid-cols-2";

/**
 * "Tambah aset" (no `edit`) and "Ubah data" (`edit` given). Editing changes master fields only: the number and unit are
 * fixed (except a temporary "-TMP-" number from the PM tool, which can be replaced once), and PIC / location / condition change through Catat perubahan so they stay in the history.
 */
export function AssetForm({ units, defaultUnitId, options, edit }: {
  units: Unit[];
  defaultUnitId: string;
  options: AssetOptions;
  edit?: { assetNumber: string; values: Record<string, string> };
}) {
  const [state, onSubmit, pending] = useFormAction<FormState>(edit ? updateAssetAction : createAssetAction, {});
  const [unitId, setUnitId] = useState(defaultUnitId);
  const unit = units.find((u) => u.id === unitId);
  const people = options.people.filter((p) => p.unitId === unitId);
  const v = edit?.values ?? {};
  const back = edit ? `/assets/${encodeURIComponent(edit.assetNumber)}` : "/assets";
  const singleUnit = !!edit || units.length < 2;

  return (
    <form onSubmit={onSubmit} className="flex max-w-[880px] flex-col gap-6 rounded-lg border border-line bg-card p-6">
      <FormSection title="Identitas">
        <div className={GRID}>
          <FormField label="Unit pemilik" hint={edit ? "Tidak bisa dipindah dari sini." : undefined}>
            {/* A disabled select isn't submitted, so a fixed unit goes in a hidden field. */}
            {singleUnit && <input type="hidden" name="unitId" value={unitId} />}
            <Select name={singleUnit ? undefined : "unitId"} value={unitId} onChange={(e) => setUnitId(e.target.value)} required disabled={singleUnit}>
              {units.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.code})</option>)}
            </Select>
          </FormField>
          {edit ? (
            isTemporaryAssetNumber(edit.assetNumber) ? (
              <FormField label="Nomor aset" hint="Nomor sementara dari alat PM. Ganti dengan nomor aset asli; setelah itu tidak bisa diganti lagi.">
                <input type="hidden" name="assetNumber" value={edit.assetNumber} />
                <Input name="asset_number" defaultValue={edit.assetNumber} required autoComplete="off" />
              </FormField>
            ) : (
              <FormField label="Nomor aset" hint="Tidak bisa diganti: dipakai di label QR, riwayat, dan dokumen.">
                <input type="hidden" name="assetNumber" value={edit.assetNumber} />
                <Input value={edit.assetNumber} readOnly disabled />
              </FormField>
            )
          ) : (
            <FormField label="Nomor aset" hint="Isi label QR, unik di semua unit. Tidak bisa diganti setelah disimpan.">
              <Input name="asset_number" placeholder={`mis. ${unit?.code ?? "ACM"}-IT8024-NBK001`} required autoComplete="off" />
            </FormField>
          )}
          <FormField label="Deskripsi"><Input name="asset_description" defaultValue={v.asset_description} placeholder="mis. BA17ITBAN006" /></FormField>
          <FormField label="Grup aset" hint="Dipakai untuk filter Jenis dan template maintenance.">
            <Input name="asset_group" defaultValue={v.asset_group} placeholder="mis. IT.NBPC-ACM" list="asset-groups" />
          </FormField>
          <FormField label="No. seri"><Input name="serial_number" defaultValue={v.serial_number} /></FormField>
          <FormField label="Tingkat kritis">
            <Select name="asset_criticality" defaultValue={v.asset_criticality ?? ""}>
              <option value="">Belum diisi</option>
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
            </Select>
          </FormField>
        </div>
        <FormField label="Catatan master"><Textarea name="message" defaultValue={v.message} /></FormField>
      </FormSection>

      {!edit && (
        <FormSection title="Kondisi awal">
          <div className={GRID}>
            <FormField label="Pemakai" hint="Kosong = di stok IT. Kalau diisi, tercatat sebagai serah terima di riwayat.">
              <Select name="picUserId" defaultValue="" key={unitId}>
                <option value="">Di stok IT</option>
                {people.map((p) => <option key={p.id} value={p.id}>{p.fullName}{p.department ? ` · ${p.department}` : ""}</option>)}
              </Select>
            </FormField>
            <FormField label="Lokasi"><Input name="location" placeholder="mis. Kantor pusat · Lt.5" list="asset-locations" /></FormField>
            <FormField label="Kondisi">
              <Select name="condition" defaultValue="new">
                <option value="">Belum diisi</option>
                {(Object.keys(CONDITION_LABEL) as AssetCondition[]).map((c) => <option key={c} value={c}>{CONDITION_LABEL[c]}</option>)}
              </Select>
            </FormField>
            <FormField label="Kelengkapan"><Input name="accessories" placeholder="mis. Charger, tas" /></FormField>
          </div>
        </FormSection>
      )}

      {ASSET_FIELD_GROUPS.map((g) => (
        <FormSection key={g.title} title={g.title}>
          <div className={GRID}>
            {g.fields.map((f) => (
              <FormField key={f.key} label={f.label} hint={f.hint}>
                <Input
                  name={f.key}
                  defaultValue={v[f.key]}
                  placeholder={f.placeholder}
                  inputMode={f.numeric ? "numeric" : undefined}
                  list={f.departments ? "asset-departments" : f.key === "manufacture" ? "laptop-brands" : f.key === "machine_device_name" ? "laptop-names" : undefined}
                />
              </FormField>
            ))}
          </div>
        </FormSection>
      ))}

      <datalist id="asset-groups">{options.groups.map((x) => <option key={x} value={x} />)}</datalist>
      <datalist id="asset-departments">{options.departments.map((x) => <option key={x} value={x} />)}</datalist>
      <datalist id="asset-locations">{options.locations.map((x) => <option key={x} value={x} />)}</datalist>

      <datalist id="laptop-brands">{[...new Set(options.laptopModels.map((m) => m.brand))].map((x) => <option key={x} value={x} />)}</datalist>
      <datalist id="laptop-names">{[...new Set(options.laptopModels.map((m) => m.name))].map((x) => <option key={x} value={x} />)}</datalist>

      {edit && (
        <p className="t-caption m-0 text-ink-muted">
          Pemakai, lokasi, dan kondisi diubah lewat Catat perubahan supaya tercatat di riwayat. Impor Excel berikutnya akan menimpa data di halaman ini.
        </p>
      )}
      <FormMessage state={state} />
      <FormFooter>
        <ButtonLink href={back}>Batal</ButtonLink>
        <SubmitButton pending={pending} pendingLabel="Menyimpan…">{edit ? "Simpan perubahan" : "Tambah aset"}</SubmitButton>
      </FormFooter>
    </form>
  );
}
