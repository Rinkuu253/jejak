// Mirrors the Jejak ERD (aset-it-schema). RLS policies, SQL functions and triggers live in drizzle/0001_rls_functions.sql.
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  customType,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import * as v from "../../domain/values";

const citext = customType<{ data: string }>({ dataType: () => "citext" });

const ts = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => ts("created_at").notNull().defaultNow();
const updatedAt = () => ts("updated_at").notNull().defaultNow();
const id = () => uuid("id").primaryKey().defaultRandom();

/** CHECK (col IN (...)) — nullable columns still pass when NULL. */
const oneOf = (name: string, col: AnyPgColumn, values: readonly string[]) =>
  check(name, sql`${col} in (${sql.join(values.map((x) => sql.raw(`'${x}'`)), sql`, `)})`);

// ---------------------------------------------------------------- Akses & unit

export const units = pgTable("units", {
  id: id(),
  name: text("name").notNull(),
  code: text("code").notNull().unique(),
  note: text("note"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const roles = pgTable("roles", {
  id: id(),
  name: text("name").notNull().unique(),
  description: text("description"),
  allUnits: boolean("all_units").notNull().default(false),
  isSystem: boolean("is_system").notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const menus = pgTable("menus", {
  id: id(),
  key: text("key").notNull().unique(),
  label: text("label").notNull(),
  groupLabel: text("group_label").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  actions: text("actions").array().notNull(),
});

export const rolePermissions = pgTable(
  "role_permissions",
  {
    id: id(),
    roleId: uuid("role_id").notNull().references(() => roles.id, { onDelete: "cascade" }),
    menuId: uuid("menu_id").notNull().references(() => menus.id, { onDelete: "cascade" }),
    canView: boolean("can_view").notNull().default(false),
    canCreate: boolean("can_create").notNull().default(false),
    canUpdate: boolean("can_update").notNull().default(false),
    canDelete: boolean("can_delete").notNull().default(false),
    canExport: boolean("can_export").notNull().default(false),
  },
  (t) => [unique("role_permissions_role_menu").on(t.roleId, t.menuId)],
);

export const users = pgTable(
  "users",
  {
    id: id(),
    unitId: uuid("unit_id").notNull().references(() => units.id),
    roleId: uuid("role_id").notNull().references(() => roles.id),
    fullName: text("full_name").notNull(),
    username: citext("username").notNull().unique(),
    email: citext("email").unique(),
    /** Not in the ERD: the design shows "Rina A. · Finance" and groups usage per department. */
    department: text("department"),
    passwordHash: text("password_hash").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    /** failed_logins and locked_until are no longer used: see login_throttle. */
    failedLogins: integer("failed_logins").notNull().default(0),
    lockedUntil: ts("locked_until"),
    /** Tokens carry this number; raising it ends every session of the account. */
    sessionVersion: integer("session_version").notNull().default(0),
    lastLoginAt: ts("last_login_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("users_unit_idx").on(t.unitId)],
);

/**
 * Password attempts per account + address, per account (address "") and per address (account ""). `account` is a user
 * id, or a hash of what was typed when no such user exists. Written only by the login_* SQL functions.
 */
export const loginThrottle = pgTable(
  "login_throttle",
  {
    account: text("account").notNull(),
    ip: text("ip").notNull(),
    hits: integer("hits").notNull().default(0),
    resetAt: ts("reset_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.account, t.ip] }), index("login_throttle_reset_idx").on(t.resetAt)],
);

/** Tokens signed out before they expired. Rows are dropped once the token would have expired anyway. */
export const revokedTokens = pgTable("revoked_tokens", {
  id: uuid("id").primaryKey(),
  expiresAt: ts("expires_at").notNull(),
});

/**
 * People who hold assets, email accounts and (later) licences. Separate from `users`: an employee needs no login.
 * Names may repeat, so every link uses the id. user_id is set when the same person also has a Jejak account.
 */
export const employees = pgTable(
  "employees",
  {
    id: id(),
    unitId: uuid("unit_id").notNull().references(() => units.id),
    fullName: text("full_name").notNull(),
    /** NIK: a label to tell people apart, never a key. */
    employeeNo: text("employee_no"),
    department: text("department"),
    jobTitle: text("job_title"),
    isActive: boolean("is_active").notNull().default(true),
    userId: uuid("user_id").unique().references(() => users.id, { onDelete: "set null" }),
    note: text("note"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("employees_unit_name").on(t.unitId, sql`lower(${t.fullName})`), uniqueIndex("employees_unit_no").on(t.unitId, sql`lower(${t.employeeNo})`)],
);

// ---------------------------------------------------------------- Aset & riwayat

/** Master list of laptop brands and types, shared by all units. Filled by the assets_set_laptop_model trigger and by hand. */
export const laptopModels = pgTable(
  "laptop_models",
  {
    id: id(),
    brand: text("brand").notNull(),
    name: text("name").notNull(),
    note: text("note"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("laptop_models_brand_name").on(sql`lower(${t.brand})`, sql`lower(${t.name})`)],
);

/** Every spelling that means a model ("dell latitude 5440"), so renaming or merging a model survives the next report. */
export const laptopModelAliases = pgTable("laptop_model_aliases", {
  id: id(),
  modelId: uuid("model_id").notNull().references(() => laptopModels.id, { onDelete: "cascade" }),
  key: text("key").notNull().unique(),
});

export const assets = pgTable(
  "assets",
  {
    id: id(),
    unitId: uuid("unit_id").notNull().references(() => units.id),
    assetNumber: text("asset_number").notNull().unique(),
    // master columns: only filled by import_asset_master()
    area: text("area"),
    owningDepartment: text("owning_department"),
    assetGroup: text("asset_group"),
    // Parent by UUID (Mat's rule: links between records use ids, never the human-facing number).
    parentAssetId: uuid("parent_asset_id"),
    wipAccountingClass: text("wip_accounting_class"),
    opmNumber: text("opm_number"),
    faAssetNumber: text("fa_asset_number"),
    description: text("description"),
    serialNumber: text("serial_number"),
    criticality: text("criticality"),
    netBookValue: numeric("net_book_value"),
    spec: jsonb("spec").$type<Record<string, string>>().notNull().default({}),
    masterSyncedAt: ts("master_synced_at"),
    // internal columns: changed through asset_events
    status: text("status").$type<v.AssetStatus>().notNull().default("available"),
    /** The holder. */
    employeeId: uuid("employee_id").references(() => employees.id),
    // Replaced by employee_id in 0008 and no longer read or written; to be dropped in a later migration.
    legacyPicUserId: uuid("pic_user_id").references(() => users.id),
    legacyPicName: text("pic_name"),
    location: text("location"),
    condition: text("condition").$type<v.AssetCondition>(),
    accessories: text("accessories"),
    deviceInfo: jsonb("device_info").$type<Record<string, unknown>>().notNull().default({}),
    biosSerial: text("bios_serial"),
    hostname: text("hostname"),
    /** Set by the assets_set_laptop_model trigger; null when the asset isn't a laptop or its type is unknown. */
    laptopModelId: uuid("laptop_model_id").references(() => laptopModels.id),
    createdBy: uuid("created_by").references(() => users.id),
    updatedBy: uuid("updated_by").references(() => users.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    foreignKey({ name: "assets_parent_fk", columns: [t.parentAssetId], foreignColumns: [t.id] }).onDelete("set null"),
    oneOf("assets_criticality_check", t.criticality, v.CRITICALITIES),
    oneOf("assets_status_check", t.status, v.ASSET_STATUSES),
    oneOf("assets_condition_check", t.condition, v.ASSET_CONDITIONS),
    check("assets_pic_check", sql`${t.legacyPicUserId} is null or ${t.legacyPicName} is null`),
    index("assets_unit_status_idx").on(t.unitId, t.status),
    index("assets_pic_idx").on(t.legacyPicUserId),
    index("assets_employee_idx").on(t.employeeId),
    index("assets_parent_idx").on(t.parentAssetId),
    index("assets_serial_idx").on(t.serialNumber),
    index("assets_laptop_model_idx").on(t.laptopModelId),
  ],
);

export const assetEvents = pgTable(
  "asset_events",
  {
    id: id(),
    assetId: uuid("asset_id").notNull().references(() => assets.id),
    unitId: uuid("unit_id").notNull().references(() => units.id),
    eventType: text("event_type").notNull(),
    occurredAt: ts("occurred_at").notNull(),
    beforeState: jsonb("before_state").$type<Record<string, unknown>>(),
    afterState: jsonb("after_state").$type<Record<string, unknown>>(),
    note: text("note"),
    ticketNo: text("ticket_no"),
    correctsId: uuid("corrects_id").references((): AnyPgColumn => assetEvents.id),
    docStatus: text("doc_status").$type<v.EventDocStatus>().notNull().default("not_required"),
    createdBy: uuid("created_by").notNull().references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [
    oneOf("asset_events_doc_status_check", t.docStatus, v.EVENT_DOC_STATUSES),
    index("asset_events_asset_idx").on(t.assetId, t.occurredAt.desc()),
    index("asset_events_unit_idx").on(t.unitId, t.occurredAt.desc()),
    // Beranda: latest activity, and since when an asset has its status. nullsFirst: what a plain "order by ... desc" needs.
    index("asset_events_recent_idx").on(t.occurredAt.desc().nullsFirst(), t.createdAt.desc().nullsFirst()),
    index("asset_events_status_idx").on(t.assetId, t.occurredAt.desc()).where(sql`${t.afterState} ? 'status'`),
  ],
);

export const assetMasterImport = pgTable("asset_master_import", {
  assetNumber: text("asset_number"),
  area: text("area"),
  owningDepartment: text("owning_department"),
  assetGroup: text("asset_group"),
  parentAssetNumber: text("parent_asset_number"),
  wipAccountingClass: text("wip_accounting_class"),
  opmNumber: text("opm_number"),
  faAssetNumber: text("fa_asset_number"),
  assetDescription: text("asset_description"),
  serialNumber: text("serial_number"),
  assetCriticality: text("asset_criticality"),
  netBookValue: text("net_book_value"),
  machineId: text("machine_id"),
  machineDeviceName: text("machine_device_name"),
  manufacture: text("manufacture"),
  roomLocation: text("room_location"),
  machineDeviceType: text("machine_device_type"),
  machineDeviceSn: text("machine_device_sn"),
  manufacturerYear: text("manufacturer_year"),
  startUsingYear: text("start_using_year"),
  specStatus: text("spec_status"),
  capacity: text("capacity"),
  lineProduksi: text("line_produksi"),
  message: text("message"),
  faNumber: text("fa_number"),
  unitCode: text("unit_code"),
});

// ---------------------------------------------------------------- Audit

export const audits = pgTable("audits", {
  id: id(),
  unitId: uuid("unit_id").notNull().references(() => units.id),
  title: text("title").notNull(),
  location: text("location"),
  startedAt: ts("started_at").notNull().defaultNow(),
  finishedAt: ts("finished_at"),
  createdBy: uuid("created_by").notNull().references(() => users.id),
});

export const auditItems = pgTable(
  "audit_items",
  {
    id: id(),
    auditId: uuid("audit_id").notNull().references(() => audits.id, { onDelete: "cascade" }),
    unitId: uuid("unit_id").notNull().references(() => units.id),
    assetId: uuid("asset_id").notNull().references(() => assets.id),
    result: text("result").notNull().default("pending"),
    scannedAt: ts("scanned_at"),
    scannedBy: uuid("scanned_by").references(() => users.id),
    note: text("note"),
  },
  (t) => [
    oneOf("audit_items_result_check", t.result, v.AUDIT_RESULTS),
    unique("audit_items_audit_asset").on(t.auditId, t.assetId),
    index("audit_items_asset_idx").on(t.assetId),
  ],
);

// ---------------------------------------------------------------- Dokumen

export const documentTypes = pgTable("document_types", {
  id: id(),
  key: text("key").notNull().unique(),
  label: text("label").notNull(),
  numberPrefix: text("number_prefix").notNull(),
  needsSignature: boolean("needs_signature").notNull().default(true),
});

export const documentRules = pgTable("document_rules", {
  id: id(),
  eventType: text("event_type").notNull().unique(),
  docTypeId: uuid("doc_type_id").notNull().references(() => documentTypes.id),
  required: boolean("required").notNull().default(true),
});

export const documentSequences = pgTable(
  "document_sequences",
  {
    unitId: uuid("unit_id").notNull().references(() => units.id),
    prefix: text("prefix").notNull(),
    year: integer("year").notNull(),
    month: integer("month").notNull(),
    lastNo: integer("last_no").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.unitId, t.prefix, t.year, t.month] })],
);

export const documents = pgTable(
  "documents",
  {
    id: id(),
    unitId: uuid("unit_id").notNull().references(() => units.id),
    docTypeId: uuid("doc_type_id").notNull().references(() => documentTypes.id),
    docNumber: text("doc_number").notNull().unique(),
    eventId: uuid("event_id").references(() => assetEvents.id),
    pmScheduleId: uuid("pm_schedule_id").references((): AnyPgColumn => pmSchedules.id),
    status: text("status").$type<v.DocumentStatus>().notNull().default("waiting_signature"),
    generatedKey: text("generated_key"),
    isLegacy: boolean("is_legacy").notNull().default(false),
    docDate: date("doc_date").notNull().default(sql`current_date`),
    createdBy: uuid("created_by").notNull().references(() => users.id),
    createdAt: createdAt(),
    completedAt: ts("completed_at"),
  },
  (t) => [
    oneOf("documents_status_check", t.status, v.DOCUMENT_STATUSES),
    index("documents_unit_status_idx").on(t.unitId, t.status),
    index("documents_event_idx").on(t.eventId),
  ],
);

export const attachments = pgTable(
  "attachments",
  {
    id: id(),
    unitId: uuid("unit_id").notNull().references(() => units.id),
    assetId: uuid("asset_id").references(() => assets.id),
    eventId: uuid("event_id").references(() => assetEvents.id),
    documentId: uuid("document_id").references(() => documents.id),
    pmScheduleId: uuid("pm_schedule_id").references((): AnyPgColumn => pmSchedules.id),
    kind: text("kind").$type<v.AttachmentKind>().notNull(),
    version: integer("version").notNull().default(1),
    replacedBy: uuid("replaced_by").references((): AnyPgColumn => attachments.id),
    fileName: text("file_name").notNull(),
    storageKey: text("storage_key").notNull().unique(),
    mimeType: text("mime_type"),
    sizeBytes: bigint("size_bytes", { mode: "number" }),
    pageCount: integer("page_count"),
    createdBy: uuid("created_by").notNull().references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [
    oneOf("attachments_kind_check", t.kind, v.ATTACHMENT_KINDS),
    index("attachments_asset_idx").on(t.assetId),
    index("attachments_document_idx").on(t.documentId),
    index("attachments_event_idx").on(t.eventId),
  ],
);

// ---------------------------------------------------------------- Preventive maintenance

export const pmCampaigns = pgTable("pm_campaigns", {
  id: id(),
  unitId: uuid("unit_id").notNull().references(() => units.id),
  name: text("name").notNull(),
  startDate: date("start_date").notNull(),
  endDate: date("end_date").notNull(),
  windowDays: integer("window_days").notNull().default(7),
  maxRevisions: integer("max_revisions").notNull().default(2),
  intervalMonths: integer("interval_months").notNull().default(12),
  holidays: date("holidays").array().notNull().default(sql`'{}'::date[]`),
  createdBy: uuid("created_by").references(() => users.id),
  createdAt: createdAt(),
});

export const pmChecklistTemplates = pgTable("pm_checklist_templates", {
  id: id(),
  name: text("name").notNull(),
  assetGroup: text("asset_group").unique(),
  isActive: boolean("is_active").notNull().default(true),
});

export const pmChecklistItems = pgTable(
  "pm_checklist_items",
  {
    id: id(),
    templateId: uuid("template_id").notNull().references(() => pmChecklistTemplates.id, { onDelete: "cascade" }),
    sortOrder: integer("sort_order").notNull().default(0),
    itemGroup: text("item_group").notNull(),
    label: text("label").notNull(),
    checkType: text("check_type").notNull().default("manual"),
    autoKey: integer("auto_key"),
    isActive: boolean("is_active").notNull().default(true),
  },
  (t) => [oneOf("pm_checklist_items_check_type_check", t.checkType, v.CHECK_TYPES)],
);

export const pmSchedules = pgTable(
  "pm_schedules",
  {
    id: id(),
    unitId: uuid("unit_id").notNull().references(() => units.id),
    campaignId: uuid("campaign_id").notNull().references(() => pmCampaigns.id),
    assetId: uuid("asset_id").notNull().references(() => assets.id),
    templateId: uuid("template_id").notNull().references(() => pmChecklistTemplates.id),
    technicianId: uuid("technician_id").references(() => users.id),
    dueDate: date("due_date").notNull(),
    windowStart: date("window_start").notNull(),
    windowEnd: date("window_end").notNull(),
    plannedAt: ts("planned_at"),
    estMinutes: integer("est_minutes").notNull().default(60),
    agreedWith: text("agreed_with"),
    agreedVia: text("agreed_via"),
    agreedAt: ts("agreed_at"),
    revisionCount: integer("revision_count").notNull().default(0),
    status: text("status").notNull().default("planned"),
    startedAt: ts("started_at"),
    finishedAt: ts("finished_at"),
    overallCondition: text("overall_condition"),
    signedByName: text("signed_by_name"),
    signedAt: ts("signed_at"),
    nextDueDate: date("next_due_date"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    oneOf("pm_schedules_agreed_via_check", t.agreedVia, v.AGREED_VIA),
    oneOf("pm_schedules_status_check", t.status, v.PM_STATUSES),
    oneOf("pm_schedules_overall_condition_check", t.overallCondition, v.PM_CONDITIONS),
    unique("pm_schedules_campaign_asset").on(t.campaignId, t.assetId),
    index("pm_schedules_unit_due_idx").on(t.unitId, t.dueDate),
    index("pm_schedules_asset_idx").on(t.assetId),
  ],
);

/**
 * The checklist a schedule is held to, copied from its template when the schedule is made.
 * Editing a template later changes new campaigns only: finished reports keep the items and labels they were done with.
 */
export const pmScheduleItems = pgTable(
  "pm_schedule_items",
  {
    unitId: uuid("unit_id").notNull().references(() => units.id),
    scheduleId: uuid("schedule_id").notNull().references(() => pmSchedules.id, { onDelete: "cascade" }),
    itemId: uuid("item_id").notNull().references(() => pmChecklistItems.id),
    sortOrder: integer("sort_order").notNull(),
    itemGroup: text("item_group").notNull(),
    label: text("label").notNull(),
    checkType: text("check_type").notNull(),
    autoKey: integer("auto_key"),
  },
  (t) => [
    primaryKey({ columns: [t.scheduleId, t.itemId] }),
    oneOf("pm_schedule_items_check_type_check", t.checkType, v.CHECK_TYPES),
    index("pm_schedule_items_item_idx").on(t.itemId),
  ],
);

export const pmRevisions = pgTable(
  "pm_revisions",
  {
    id: id(),
    unitId: uuid("unit_id").notNull().references(() => units.id),
    scheduleId: uuid("schedule_id").notNull().references(() => pmSchedules.id, { onDelete: "cascade" }),
    oldAt: ts("old_at"),
    newAt: ts("new_at").notNull(),
    requestedBy: text("requested_by").notNull(),
    counted: boolean("counted").notNull(),
    reason: text("reason"),
    createdBy: uuid("created_by").notNull().references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [oneOf("pm_revisions_requested_by_check", t.requestedBy, v.REVISION_REQUESTERS)],
);

export const deviceReports = pgTable(
  "device_reports",
  {
    id: id(),
    unitId: uuid("unit_id").notNull().references(() => units.id),
    assetId: uuid("asset_id").references(() => assets.id),
    scheduleId: uuid("schedule_id").references(() => pmSchedules.id),
    assetNumber: text("asset_number"),
    hostname: text("hostname"),
    biosSerial: text("bios_serial"),
    matchedBy: text("matched_by"),
    payload: jsonb("payload").notNull(),
    uploadedBy: uuid("uploaded_by").notNull().references(() => users.id),
    receivedAt: ts("received_at").notNull().defaultNow(),
  },
  (t) => [oneOf("device_reports_matched_by_check", t.matchedBy, v.MATCHED_BY)],
);

/**
 * BitLocker recovery keys from the PM tool, kept out of assets.device_info and device_reports.payload.
 * No unit_id: row level security follows the asset, so the keys move along when the asset changes unit.
 */
export const bitlockerKeys = pgTable(
  "bitlocker_keys",
  {
    id: id(),
    assetId: uuid("asset_id").notNull().references(() => assets.id, { onDelete: "cascade" }),
    drive: text("drive").notNull(),
    keyId: text("key_id"),
    /** Encrypted by the API (security/recovery-key.ts); the database never sees the key itself. */
    recoveryKey: text("recovery_key").notNull(),
    recoveryKeyHash: text("recovery_key_hash"),
    reportedBy: uuid("reported_by").references(() => users.id),
    firstSeenAt: ts("first_seen_at").notNull().defaultNow(),
    lastSeenAt: ts("last_seen_at").notNull().defaultNow(),
  },
  (t) => [
    unique("bitlocker_keys_asset_hash").on(t.assetId, t.recoveryKeyHash),
    check("bitlocker_keys_sealed_check", sql`${t.recoveryKey} LIKE 'v1.%' AND ${t.recoveryKeyHash} IS NOT NULL`),
  ],
);

/** Who opened which recovery key. Append-only for the app login. */
export const bitlockerKeyViews = pgTable(
  "bitlocker_key_views",
  {
    id: id(),
    keyId: uuid("key_id").notNull().references(() => bitlockerKeys.id),
    userId: uuid("user_id").notNull().references(() => users.id),
    viewedAt: ts("viewed_at").notNull().defaultNow(),
  },
  (t) => [index("bitlocker_key_views_viewed_at_idx").on(t.viewedAt)],
);

/**
 * MAC addresses. A row belongs either to an asset (then hostname and unit come from the asset and follow it) or, for a
 * device that isn't an asset yet, to a unit with its own hostname text.
 */
export const networkMacs = pgTable(
  "network_macs",
  {
    id: id(),
    assetId: uuid("asset_id").references(() => assets.id, { onDelete: "cascade" }),
    unitId: uuid("unit_id").references(() => units.id),
    hostname: text("hostname"),
    /** "AA-BB-CC-DD-EE-FF" */
    mac: text("mac").notNull(),
    /** The random address in use when it differs from the card's own. */
    activeMac: text("active_mac"),
    isRandom: boolean("is_random").notNull().default(false),
    adapter: text("adapter"),
    lastIp: text("last_ip"),
    source: text("source").$type<v.MacSource>().notNull().default("manual"),
    note: text("note"),
    lastSeenAt: ts("last_seen_at"),
    createdBy: uuid("created_by").references(() => users.id),
    updatedBy: uuid("updated_by").references(() => users.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("network_macs_owner_check", sql`(${t.assetId} is null) <> (${t.unitId} is null)`),
    oneOf("network_macs_source_check", t.source, v.MAC_SOURCES),
    unique("network_macs_asset_mac").on(t.assetId, t.mac),
    unique("network_macs_unit_mac").on(t.unitId, t.mac),
    index("network_macs_mac_idx").on(t.mac),
  ],
);

/** Office email accounts. The address is only a unique label; passwords are never stored here. */
export const emailAccounts = pgTable(
  "email_accounts",
  {
    id: id(),
    unitId: uuid("unit_id").notNull().references(() => units.id),
    address: text("address").notNull(),
    kind: text("kind").$type<v.EmailKind>().notNull().default("personal"),
    /** The owner, or for a shared mailbox the person in charge. */
    employeeId: uuid("employee_id").references(() => employees.id),
    isActive: boolean("is_active").notNull().default(true),
    note: text("note"),
    createdBy: uuid("created_by").references(() => users.id),
    updatedBy: uuid("updated_by").references(() => users.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    oneOf("email_accounts_kind_check", t.kind, v.EMAIL_KINDS),
    check("email_accounts_owner_check", sql`${t.kind} = 'shared' or ${t.employeeId} is not null`),
    uniqueIndex("email_accounts_address").on(sql`lower(${t.address})`),
    index("email_accounts_unit_idx").on(t.unitId),
    index("email_accounts_employee_idx").on(t.employeeId),
  ],
);

/** Paid licences: email (Microsoft 365, …) and software. Product keys are not stored here. */
export const licenses = pgTable(
  "licenses",
  {
    id: id(),
    unitId: uuid("unit_id").notNull().references(() => units.id),
    name: text("name").notNull(),
    vendor: text("vendor"),
    category: text("category").$type<v.LicenseCategory>().notNull(),
    target: text("target").$type<v.LicenseTarget>().notNull(),
    seats: integer("seats").notNull(),
    startDate: date("start_date"),
    /** Last day it is valid. Null = no end date. */
    expiresAt: date("expires_at"),
    contractNo: text("contract_no"),
    note: text("note"),
    createdBy: uuid("created_by").references(() => users.id),
    updatedBy: uuid("updated_by").references(() => users.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    oneOf("licenses_category_check", t.category, v.LICENSE_CATEGORIES),
    oneOf("licenses_target_check", t.target, v.LICENSE_TARGETS),
    check("licenses_email_target_check", sql`(${t.category} = 'email') = (${t.target} = 'email')`),
    check("licenses_seats_check", sql`${t.seats} > 0`),
    index("licenses_unit_idx").on(t.unitId),
  ],
);

/** One used seat. No unit_id: row level security follows the licence. */
export const licenseAssignments = pgTable(
  "license_assignments",
  {
    id: id(),
    licenseId: uuid("license_id").notNull().references(() => licenses.id, { onDelete: "cascade" }),
    assetId: uuid("asset_id").references(() => assets.id, { onDelete: "cascade" }),
    employeeId: uuid("employee_id").references(() => employees.id),
    emailId: uuid("email_id").references(() => emailAccounts.id, { onDelete: "cascade" }),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [
    check("license_assignments_target_check", sql`num_nonnulls(${t.assetId}, ${t.employeeId}, ${t.emailId}) = 1`),
    unique("license_assignments_asset").on(t.licenseId, t.assetId),
    unique("license_assignments_employee").on(t.licenseId, t.employeeId),
    unique("license_assignments_email").on(t.licenseId, t.emailId),
    index("license_assignments_asset_idx").on(t.assetId),
    index("license_assignments_employee_idx").on(t.employeeId),
    index("license_assignments_email_idx").on(t.emailId),
  ],
);

export const pmResults = pgTable(
  "pm_results",
  {
    id: id(),
    unitId: uuid("unit_id").notNull().references(() => units.id),
    scheduleId: uuid("schedule_id").notNull().references(() => pmSchedules.id, { onDelete: "cascade" }),
    itemId: uuid("item_id").notNull().references(() => pmChecklistItems.id),
    result: text("result").notNull(),
    source: text("source").notNull().default("manual"),
    value: text("value"),
    note: text("note"),
    updatedBy: uuid("updated_by").references(() => users.id),
    updatedAt: updatedAt(),
    guideVersionId: uuid("guide_version_id").references((): AnyPgColumn => kbVersions.id),
  },
  (t) => [
    oneOf("pm_results_result_check", t.result, v.PM_RESULTS),
    oneOf("pm_results_source_check", t.source, v.RESULT_SOURCES),
    unique("pm_results_schedule_item").on(t.scheduleId, t.itemId),
    // Laporan: checklist items that fail most.
    index("pm_results_ng_idx").on(t.scheduleId, t.itemId).where(sql`${t.result} = 'ng'`),
  ],
);

export const pmFindings = pgTable(
  "pm_findings",
  {
    id: id(),
    unitId: uuid("unit_id").notNull().references(() => units.id),
    scheduleId: uuid("schedule_id").notNull().references(() => pmSchedules.id, { onDelete: "cascade" }),
    itemId: uuid("item_id").references(() => pmChecklistItems.id),
    description: text("description").notNull(),
    actionTaken: text("action_taken"),
    partReplaced: text("part_replaced"),
    ticketNo: text("ticket_no"),
    repairEventId: uuid("repair_event_id").references(() => assetEvents.id),
    createdBy: uuid("created_by").notNull().references(() => users.id),
    createdAt: createdAt(),
    guideVersionId: uuid("guide_version_id").references((): AnyPgColumn => kbVersions.id),
    observedValue: text("observed_value"),
    rootCause: text("root_cause"),
    followUp: text("follow_up"),
    outcome: text("outcome"),
    resolvedAt: ts("resolved_at"),
  },
  (t) => [oneOf("pm_findings_follow_up_check", t.followUp, v.FOLLOW_UPS)],
);

// ---------------------------------------------------------------- Knowledge base

export const kbArticles = pgTable(
  "kb_articles",
  {
    id: id(),
    kind: text("kind").notNull(),
    slug: citext("slug").notNull().unique(),
    title: text("title").notNull(),
    checklistItemId: uuid("checklist_item_id").references(() => pmChecklistItems.id),
    assetGroups: text("asset_groups").array().notNull().default(sql`'{}'::text[]`),
    os: text("os").array().notNull().default(sql`'{}'::text[]`),
    tags: text("tags").array().notNull().default(sql`'{}'::text[]`),
    status: text("status").notNull().default("draft"),
    currentVersionId: uuid("current_version_id").references((): AnyPgColumn => kbVersions.id),
    aiUsable: boolean("ai_usable").notNull().default(true),
    ownerId: uuid("owner_id").references(() => users.id),
    reviewEveryMonths: integer("review_every_months").notNull().default(12),
    reviewedAt: date("reviewed_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [oneOf("kb_articles_kind_check", t.kind, v.KB_KINDS), oneOf("kb_articles_status_check", t.status, v.KB_STATUSES)],
);

export const kbVersions = pgTable(
  "kb_versions",
  {
    id: id(),
    articleId: uuid("article_id").notNull().references((): AnyPgColumn => kbArticles.id),
    version: integer("version").notNull(),
    summary: text("summary").notNull(),
    steps: jsonb("steps").notNull().default([]),
    passCriteria: text("pass_criteria"),
    failCriteria: text("fail_criteria"),
    failAction: text("fail_action"),
    defaultFollowUp: text("default_follow_up"),
    estMinutes: integer("est_minutes"),
    bodyMd: text("body_md"),
    language: text("language").notNull().default("id"),
    changeNote: text("change_note").notNull(),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [
    oneOf("kb_versions_default_follow_up_check", t.defaultFollowUp, v.FOLLOW_UPS),
    unique("kb_versions_article_version").on(t.articleId, t.version),
  ],
);

export const kbMedia = pgTable(
  "kb_media",
  {
    id: id(),
    versionId: uuid("version_id").notNull().references(() => kbVersions.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    storageKey: text("storage_key").notNull().unique(),
    altText: text("alt_text").notNull(),
    caption: text("caption"),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [oneOf("kb_media_kind_check", t.kind, v.KB_MEDIA_KINDS)],
);

export const kbLinks = pgTable(
  "kb_links",
  {
    fromArticle: uuid("from_article").notNull().references(() => kbArticles.id, { onDelete: "cascade" }),
    toArticle: uuid("to_article").notNull().references(() => kbArticles.id, { onDelete: "cascade" }),
    relation: text("relation").notNull(),
  },
  (t) => [primaryKey({ columns: [t.fromArticle, t.toArticle, t.relation] }), oneOf("kb_links_relation_check", t.relation, v.KB_RELATIONS)],
);

export const kbFeedback = pgTable("kb_feedback", {
  id: id(),
  unitId: uuid("unit_id").notNull().references(() => units.id),
  articleId: uuid("article_id").notNull().references(() => kbArticles.id),
  versionId: uuid("version_id").notNull().references(() => kbVersions.id),
  scheduleId: uuid("schedule_id").references(() => pmSchedules.id),
  userId: uuid("user_id").notNull().references(() => users.id),
  helpful: boolean("helpful").notNull(),
  comment: text("comment"),
  createdAt: createdAt(),
});

export const kbChunks = pgTable(
  "kb_chunks",
  {
    id: id(),
    sourceType: text("source_type").notNull(),
    sourceId: uuid("source_id").notNull(),
    chunkNo: integer("chunk_no").notNull(),
    content: text("content").notNull(),
    metadata: jsonb("metadata").notNull().default({}),
    contentHash: text("content_hash").notNull(),
    model: text("model"),
    embeddedAt: ts("embedded_at"),
  },
  (t) => [oneOf("kb_chunks_source_type_check", t.sourceType, v.CHUNK_SOURCES), unique("kb_chunks_source_chunk").on(t.sourceType, t.sourceId, t.chunkNo)],
);

