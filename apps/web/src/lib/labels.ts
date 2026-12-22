export type Tone = "info" | "accent" | "success" | "warning" | "danger" | "neutral";

export type AssetStatus = "in_use" | "available" | "repair" | "lost" | "disposed";
export type AssetCondition = "new" | "good" | "minor_damage" | "major_damage";
export type EventType =
  | "register" | "handover" | "return" | "move" | "repair" | "upgrade" | "lost" | "dispose" | "correction" | "maintenance";
export type DocumentStatus = "waiting_signature" | "complete" | "cancelled";
export type EventDocStatus = "not_required" | "waiting" | "complete";

export const STATUS_META: Record<AssetStatus, { label: string; tone: Tone }> = {
  in_use: { label: "Dipakai", tone: "info" },
  available: { label: "Tersedia", tone: "success" },
  repair: { label: "Perbaikan", tone: "warning" },
  lost: { label: "Hilang", tone: "danger" },
  disposed: { label: "Dihapuskan", tone: "neutral" },
};

export const LICENSE_TARGET_LABEL = { asset: "Laptop / aset", employee: "Karyawan", email: "Akun email" } as const;

export const CONDITION_LABEL: Record<AssetCondition, string> = {
  new: "Baru",
  good: "Baik",
  minor_damage: "Rusak ringan",
  major_damage: "Rusak berat",
};

export const EVENT_META: Record<EventType, { label: string; tone: Tone }> = {
  register: { label: "Aset baru", tone: "accent" },
  handover: { label: "Serah terima", tone: "info" },
  return: { label: "Pengembalian", tone: "success" },
  move: { label: "Pindah lokasi", tone: "success" },
  repair: { label: "Perbaikan", tone: "warning" },
  upgrade: { label: "Upgrade", tone: "accent" },
  lost: { label: "Hilang", tone: "danger" },
  dispose: { label: "Dihapuskan", tone: "neutral" },
  correction: { label: "Koreksi", tone: "info" },
  maintenance: { label: "Maintenance", tone: "neutral" },
};

export const DOC_STATUS_META: Record<DocumentStatus, { label: string; tone: Tone }> = {
  waiting_signature: { label: "Menunggu tanda tangan", tone: "warning" },
  complete: { label: "Lengkap", tone: "success" },
  cancelled: { label: "Dibatalkan", tone: "neutral" },
};

/** Short names for document types in tables. */
export const DOC_TYPE_SHORT: Record<string, string> = {
  bast: "Serah terima",
  ba_return: "Pengembalian",
  ba_lost: "Kehilangan",
  ba_dispose: "Penghapusan",
  pm_report: "Laporan PM",
  other: "Lainnya",
};

export const AUDIT_RESULT_META: Record<string, { label: string; tone: Tone }> = {
  pending: { label: "Belum dicek", tone: "neutral" },
  found: { label: "Ditemukan", tone: "success" },
  wrong_location: { label: "Beda lokasi", tone: "warning" },
  missing: { label: "Tidak ditemukan", tone: "danger" },
};

export const PM_STATUS_META: Record<string, { label: string; tone: Tone }> = {
  planned: { label: "Belum disepakati", tone: "neutral" },
  agreed: { label: "Disepakati", tone: "info" },
  in_progress: { label: "Dikerjakan", tone: "accent" },
  done: { label: "Selesai", tone: "success" },
  overdue: { label: "Terlambat", tone: "danger" },
  cancelled: { label: "Dibatalkan", tone: "neutral" },
};

export const AGREED_VIA_LABEL: Record<string, string> = { whatsapp: "WhatsApp", phone: "Telepon", email: "Email", in_person: "Bertemu langsung", other: "Lainnya" };
export const REQUESTED_BY_LABEL: Record<string, string> = {
  user: "Pemakai / atasannya (dihitung)",
  it: "Tim IT (tidak dihitung)",
  no_show: "Pemakai tidak ada di tempat (dihitung)",
  escalation: "Eskalasi: tanggal final dari IT (tidak dihitung, dikunci)",
};
export const PM_CONDITION_LABEL: Record<string, string> = { good: "Baik", fair: "Cukup, ada catatan", poor: "Buruk, perlu tindakan" };
export const FOLLOW_UP_LABEL: Record<string, string> = { replace_part: "Usulan ganti part", handled: "Sudah ditangani saat PM", monitor: "Pantau di PM berikutnya" };
export const PM_RESULT_META: Record<string, { label: string; tone: Tone }> = {
  ok: { label: "Baik", tone: "success" },
  ng: { label: "Bermasalah", tone: "warning" },
  na: { label: "Tidak berlaku", tone: "neutral" },
  check: { label: "Perlu dicek", tone: "neutral" },
};

export const FILE_KIND_LABEL: Record<string, string> = {
  photo: "Foto kondisi",
  signed_scan: "Scan bertanda tangan",
  generated_pdf: "PDF dari aplikasi",
  pm_photo_before: "Foto sebelum PM",
  pm_photo_after: "Foto sesudah PM",
  other: "Lampiran",
};

/** Device check keys (assets.device_info) shown on the Spesifikasi tab. */
export const DEVICE_INFO_LABEL: Record<string, string> = {
  model: "Merek / model",
  serial: "Nomor seri pabrik",
  cpu: "Prosesor",
  ram: "RAM",
  storage: "Penyimpanan",
  os: "Sistem operasi",
  battery: "Baterai",
  encryption: "Enkripsi disk",
  computer_name: "Nama komputer",
  bios_serial: "Nomor seri BIOS",
  bios_version: "Versi BIOS",
  ram_gb: "RAM",
  drive_sistem: "Drive sistem",
  disk_sistem_gb: "Ukuran drive sistem",
  battery_serial: "Nomor seri baterai",
  windows_license: "Lisensi Windows",
  office_installed: "Office terpasang",
  office_license: "Lisensi Office",
  domain: "Domain",
  entra_id: "Entra ID",
  net: "Jaringan",
  tpm: "TPM",
  bitlocker: "BitLocker",
};

/** Master spec keys (assets.spec) from the asset master import. */
export const SPEC_LABEL: Record<string, string> = {
  manufacture: "Merek",
  machine_device_name: "Model",
  machine_device_type: "Jenis perangkat",
  machine_device_sn: "Nomor seri pabrik",
  machine_id: "ID mesin",
  room_location: "Ruangan",
  manufacturer_year: "Tahun produksi",
  start_using_year: "Mulai dipakai",
  capacity: "Kapasitas",
  spec_status: "Status spesifikasi",
  line_produksi: "Line produksi",
  fa_number: "No. FA",
  message: "Catatan",
};

/** Timeline dot colours per tone (CSS variables so they follow the theme). */
export const TONE_DOT: Record<Tone, { dot: string; halo: string }> = {
  info: { dot: "var(--primary)", halo: "var(--primary-soft)" },
  accent: { dot: "var(--accent)", halo: "var(--accent-soft)" },
  success: { dot: "var(--success-solid)", halo: "var(--success-bg)" },
  warning: { dot: "var(--warning-solid)", halo: "var(--warning-bg)" },
  danger: { dot: "var(--danger-fg)", halo: "var(--danger-bg)" },
  neutral: { dot: "var(--ink-muted)", halo: "var(--neutral-bg)" },
};

export const KB_KIND_LABEL: Record<string, { label: string; tone: Tone }> = {
  checklist_guide: { label: "Panduan item", tone: "info" },
  troubleshooting: { label: "Troubleshooting", tone: "accent" },
  sop: { label: "SOP", tone: "neutral" },
  how_to: { label: "Cara melakukan", tone: "neutral" },
  reference: { label: "Referensi", tone: "neutral" },
};
export const KB_STATUS_LABEL: Record<string, { label: string; tone: Tone }> = {
  published: { label: "Terbit", tone: "success" },
  review: { label: "Perlu ditinjau", tone: "danger" },
  draft: { label: "Draf", tone: "warning" },
};
export const KB_FOLLOW_UP_LABEL: Record<string, string> = {
  replace_part: "Usulan ganti part",
  handled: "Sudah ditangani saat PM",
  monitor: "Pantau di PM berikutnya",
};
