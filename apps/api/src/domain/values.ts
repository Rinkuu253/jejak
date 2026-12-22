// Allowed values, exactly as the ERD's CHECK constraints list them.

export const ASSET_STATUSES = ["in_use", "available", "repair", "lost", "disposed"] as const;
export type AssetStatus = (typeof ASSET_STATUSES)[number];

export const ASSET_CONDITIONS = ["good", "minor_damage", "major_damage", "new"] as const;
export type AssetCondition = (typeof ASSET_CONDITIONS)[number];

export const CRITICALITIES = ["Low", "Medium", "High"] as const;

export const EVENT_DOC_STATUSES = ["not_required", "waiting", "complete"] as const;
export type EventDocStatus = (typeof EVENT_DOC_STATUSES)[number];

export const DOCUMENT_STATUSES = ["waiting_signature", "complete", "cancelled"] as const;
export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];

export const ATTACHMENT_KINDS = [
  "photo",
  "signed_scan",
  "generated_pdf",
  "signature",
  "pm_photo_before",
  "pm_photo_after",
  "other",
] as const;
export type AttachmentKind = (typeof ATTACHMENT_KINDS)[number];

export const AUDIT_RESULTS = ["pending", "found", "wrong_location", "missing"] as const;
export const CHECK_TYPES = ["auto", "manual"] as const;
export const AGREED_VIA = ["whatsapp", "phone", "email", "in_person", "other"] as const;
export const PM_STATUSES = ["planned", "agreed", "in_progress", "done", "overdue", "cancelled"] as const;
export const PM_CONDITIONS = ["good", "fair", "poor"] as const;
export const REVISION_REQUESTERS = ["user", "it", "no_show", "escalation"] as const;
export const MATCHED_BY = ["asset_number", "bios_serial", "hostname", "manual"] as const;
export const PM_RESULTS = ["ok", "ng", "na", "check"] as const;
export const RESULT_SOURCES = ["auto", "manual"] as const;
export const KB_KINDS = ["checklist_guide", "troubleshooting", "sop", "how_to", "reference"] as const;
export const KB_STATUSES = ["draft", "published", "archived"] as const;
export const FOLLOW_UPS = ["replace_part", "handled", "monitor"] as const;
export const KB_MEDIA_KINDS = ["image", "video", "pdf"] as const;
export const KB_RELATIONS = ["see_also", "fixes", "prerequisite"] as const;
export const CHUNK_SOURCES = ["kb_version", "finding"] as const;

export const PERMISSION_ACTIONS = ["view", "create", "update", "delete", "export"] as const;
export type Action = (typeof PERMISSION_ACTIONS)[number];

export const MAC_SOURCES = ["pm", "manual"] as const;
export type MacSource = (typeof MAC_SOURCES)[number];

export const LICENSE_CATEGORIES = ["software", "email"] as const;
export type LicenseCategory = (typeof LICENSE_CATEGORIES)[number];
/** What one seat is counted against. An email licence always goes to an email account. */
export const LICENSE_TARGETS = ["asset", "employee", "email"] as const;
export type LicenseTarget = (typeof LICENSE_TARGETS)[number];

export const EMAIL_KINDS = ["personal", "shared"] as const;
export type EmailKind = (typeof EMAIL_KINDS)[number];
