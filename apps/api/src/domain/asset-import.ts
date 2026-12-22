import { CONDITION_LABEL } from "./asset";
import { ASSET_CONDITIONS, CRITICALITIES, type AssetCondition } from "./values";

/** Columns of asset_master_import, in template order. `aliases` accept headers from the source master file. */
export const MASTER_COLUMNS = [
  { key: "asset_number", header: "Nomor Aset", aliases: ["asset number", "no aset"], required: true, hint: "Isi label QR, unik. Contoh: ACM-IT8024-NBK001" },
  { key: "unit_code", header: "Kode Unit", aliases: ["unit code", "unit"], required: true, hint: "Kode unit di menu Unit, mis. ACM. Kosong = unit yang sedang dipilih" },
  { key: "asset_description", header: "Deskripsi", aliases: ["asset description", "description"], hint: "Contoh: BA17ITBAN006" },
  { key: "asset_group", header: "Grup Aset", aliases: ["asset group"], hint: "Contoh: IT.NBPC-ACM. Dipakai untuk filter Jenis dan template maintenance" },
  { key: "serial_number", header: "No. Seri", aliases: ["serial number", "serial"] },
  { key: "asset_criticality", header: "Tingkat Kritis", aliases: ["asset criticality", "criticality"], hint: "Low, Medium, atau High" },
  { key: "area", header: "Area", aliases: [] },
  { key: "owning_department", header: "Departemen Pemilik", aliases: ["owning department"], hint: "Contoh: 3RGIT" },
  { key: "parent_asset_number", header: "Aset Induk", aliases: ["parent asset number", "parent asset"], hint: "Nomor aset induk (boleh ada di file yang sama)" },
  { key: "wip_accounting_class", header: "Kelas Akuntansi WIP", aliases: ["wip accounting class"] },
  { key: "opm_number", header: "No. OPM", aliases: ["opm number"] },
  { key: "fa_asset_number", header: "No. FA Aset", aliases: ["fa asset number"] },
  { key: "net_book_value", header: "Nilai Buku", aliases: ["net book value", "nbv"], hint: "Angka saja, mis. 1250000" },
  { key: "manufacture", header: "Merek", aliases: ["manufacture", "manufacturer", "brand"], hint: "Contoh: Dell" },
  { key: "machine_device_name", header: "Model", aliases: ["machine device name", "device name", "model"], hint: "Contoh: Latitude 5440" },
  { key: "machine_device_type", header: "Jenis Perangkat", aliases: ["machine device type", "device type"] },
  { key: "machine_device_sn", header: "SN Pabrik", aliases: ["machine device sn", "device sn"] },
  { key: "machine_id", header: "Machine ID", aliases: ["machine id"] },
  { key: "room_location", header: "Ruangan", aliases: ["room location"] },
  { key: "manufacturer_year", header: "Tahun Produksi", aliases: ["manufacturer year"] },
  { key: "start_using_year", header: "Mulai Dipakai", aliases: ["start using year"] },
  { key: "spec_status", header: "Status Spesifikasi", aliases: ["spec status"] },
  { key: "capacity", header: "Kapasitas", aliases: ["capacity"] },
  { key: "line_produksi", header: "Line Produksi", aliases: ["line produksi", "production line"] },
  { key: "message", header: "Catatan Master", aliases: ["message"] },
  { key: "fa_number", header: "FA Number", aliases: ["fa number"] },
] as const;

/** Starting state for assets that are new in this file. Ignored for existing assets: those change via Catat perubahan. */
export const STATE_COLUMNS = [
  { key: "pic", header: "Pemakai", aliases: ["pemakai (username/email)", "pic", "user"], hint: "Nama karyawan. Yang belum terdaftar otomatis didaftarkan. Kosong = di stok IT" },
  { key: "location", header: "Lokasi", aliases: ["location"], hint: "Contoh: Kantor pusat · Lt.5" },
  { key: "condition", header: "Kondisi", aliases: ["condition"], hint: "Baru, Baik, Rusak ringan, atau Rusak berat" },
  { key: "accessories", header: "Kelengkapan", aliases: ["accessories"], hint: "Contoh: Charger, tas" },
] as const;

export type MasterKey = (typeof MASTER_COLUMNS)[number]["key"];
export type StateKey = (typeof STATE_COLUMNS)[number]["key"];
export type ImportRow = { row: number } & Partial<Record<MasterKey | StateKey, string>>;

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Header text → column key; undefined for columns we don't know (they are reported, not imported). */
export function columnFor(header: string): MasterKey | StateKey | undefined {
  const h = norm(header);
  if (!h) return undefined;
  for (const c of [...MASTER_COLUMNS, ...STATE_COLUMNS]) {
    if (norm(c.header) === h || norm(c.key) === h || c.aliases.some((a) => norm(a) === h)) return c.key;
  }
  return undefined;
}

export function parseCondition(v?: string): AssetCondition | null | undefined {
  if (!v) return undefined;
  const n = norm(v);
  const hit = ASSET_CONDITIONS.find((c) => norm(c) === n || norm(CONDITION_LABEL[c]) === n);
  return hit ?? null; // null = filled in but not understood
}

/** Numbers made by the PM tool for laptops without one ("ACM-TMP-<BIOS serial>"); only these can be renamed. */
export const isTemporaryAssetNumber = (n: string) => /-TMP-/i.test(n);
export const isCriticality = (v?: string) => !v || CRITICALITIES.some((c) => c.toLowerCase() === v.trim().toLowerCase());
export const isNumberText = (v?: string) => !v || /^-?[0-9]+(\.[0-9]+)?$/.test(v.replace(/,/g, "").trim());
