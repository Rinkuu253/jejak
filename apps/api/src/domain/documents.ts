import type { EventType } from "./asset";

export type DocMode = "generate" | "upload" | "later";

/** Default rows for `document_types`; bootstrap upserts these. Numbers look like BAST/BFA/2026/11/0007. */
export const DOCUMENT_TYPES = [
  { key: "bast", label: "Berita acara serah terima", numberPrefix: "BAST", needsSignature: true },
  { key: "ba_return", label: "Berita acara pengembalian", numberPrefix: "BAP", needsSignature: true },
  { key: "ba_lost", label: "Berita acara kehilangan", numberPrefix: "BAK", needsSignature: true },
  { key: "ba_dispose", label: "Berita acara penghapusan", numberPrefix: "BAH", needsSignature: true },
  { key: "pm_report", label: "Laporan preventive maintenance", numberPrefix: "PM", needsSignature: true },
  { key: "other", label: "Dokumen lain", numberPrefix: "DOC", needsSignature: false },
] as const;

/** Default rows for `document_rules`: which event needs which paper. */
export const DOCUMENT_RULES: { eventType: EventType; docTypeKey: (typeof DOCUMENT_TYPES)[number]["key"]; required: boolean }[] = [
  { eventType: "handover", docTypeKey: "bast", required: true },
  { eventType: "return", docTypeKey: "ba_return", required: true },
  { eventType: "lost", docTypeKey: "ba_lost", required: true },
  { eventType: "dispose", docTypeKey: "ba_dispose", required: true },
  { eventType: "maintenance", docTypeKey: "pm_report", required: false },
];
