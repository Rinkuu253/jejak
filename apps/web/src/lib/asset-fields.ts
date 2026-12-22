import type { Asset } from "@/lib/api";

/** Master-data fields of an asset, grouped for the "Tambah aset" and "Ubah data" forms. Keys match the Excel template (apps/api domain/asset-import.ts). */
export interface AssetField { key: string; label: string; hint?: string; placeholder?: string; departments?: boolean; numeric?: boolean }

export const ASSET_FIELD_GROUPS: { title: string; fields: AssetField[] }[] = [
  {
    title: "Perangkat",
    fields: [
      { key: "manufacture", label: "Merek", placeholder: "mis. Dell" },
      { key: "machine_device_name", label: "Model", placeholder: "mis. Latitude 5440" },
      { key: "machine_device_type", label: "Jenis perangkat", placeholder: "mis. Notebook", hint: "Isi Notebook supaya ikut dihitung di Merek & tipe laptop." },
      { key: "machine_device_sn", label: "SN pabrik" },
      { key: "machine_id", label: "Machine ID" },
      { key: "capacity", label: "Kapasitas", placeholder: "mis. 16 GB / 512 GB SSD" },
      { key: "manufacturer_year", label: "Tahun produksi", placeholder: "mis. 2024", hint: "Dipakai untuk laporan umur aset.", numeric: true },
      { key: "start_using_year", label: "Mulai dipakai", placeholder: "mis. 2024", numeric: true },
      { key: "spec_status", label: "Status spesifikasi" },
    ],
  },
  {
    title: "Organisasi",
    fields: [
      { key: "area", label: "Area" },
      { key: "owning_department", label: "Departemen pemilik", placeholder: "mis. 3RGIT", departments: true },
      { key: "room_location", label: "Ruangan" },
      { key: "line_produksi", label: "Line produksi" },
      { key: "parent_asset_number", label: "Aset induk", hint: "Nomor aset induk yang sudah terdaftar." },
    ],
  },
  {
    title: "Akuntansi",
    fields: [
      { key: "fa_asset_number", label: "No. FA aset" },
      { key: "fa_number", label: "FA number" },
      { key: "opm_number", label: "No. OPM" },
      { key: "wip_accounting_class", label: "Kelas akuntansi WIP" },
      { key: "net_book_value", label: "Nilai buku", placeholder: "mis. 1250000", hint: "Angka saja.", numeric: true },
    ],
  },
];

/** Numbers made by the PM tool for laptops without one ("ACM-TMP-<BIOS serial>"); only these can be renamed. */
export const isTemporaryAssetNumber = (n: string) => /-TMP-/i.test(n);

/** Fields of the first section, laid out by hand in AssetForm. */
const IDENTITY_KEYS = ["asset_number", "asset_description", "asset_group", "serial_number", "asset_criticality", "message"];

export const ASSET_FIELD_KEYS: string[] = [...IDENTITY_KEYS, ...ASSET_FIELD_GROUPS.flatMap((g) => g.fields.map((f) => f.key))];

/** Template keys stored as asset columns; the rest live in `spec` under the same key (see import_asset_master). */
const COLUMN_OF: Record<string, keyof Asset> = {
  asset_description: "description",
  asset_group: "assetGroup",
  serial_number: "serialNumber",
  asset_criticality: "criticality",
  area: "area",
  owning_department: "owningDepartment",
  parent_asset_number: "parentAssetNumber",
  wip_accounting_class: "wipAccountingClass",
  opm_number: "opmNumber",
  fa_asset_number: "faAssetNumber",
  net_book_value: "netBookValue",
};

/** Current master values of an asset, keyed like the form fields, for the "Ubah data" page. */
export function assetFieldValues(asset: Asset): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of ASSET_FIELD_KEYS) {
    if (key === "asset_number") continue;
    const v = COLUMN_OF[key] ? asset[COLUMN_OF[key]] : asset.spec?.[key];
    if (v !== null && v !== undefined && v !== "") out[key] = String(v);
  }
  return out;
}
