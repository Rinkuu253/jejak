import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { AssetCondition, AssetStatus, DocumentStatus, EventDocStatus, EventType } from "./labels";

import { SESSION_COOKIE, UNIT_COOKIE } from "./cookies";
const API_URL = process.env.API_URL ?? "http://localhost:3001";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

type Query = Record<string, string | number | undefined | null>;

export async function apiFetch(path: string, init: RequestInit & { query?: Query; token?: string } = {}) {
  const { query, token: explicit, ...rest } = init;
  const token = explicit ?? (await cookies()).get(SESSION_COOKIE)?.value;
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
  const res = await fetch(`${API_URL}${path}${qs.size ? `?${qs}` : ""}`, {
    ...rest,
    cache: "no-store",
    headers: { ...(rest.headers as Record<string, string>), ...(token ? { authorization: `Bearer ${token}` } : {}) },
  });
  return res;
}

/** GET + parse; a 401 sends the user to the login page. */
export async function api<T>(path: string, query?: Query): Promise<T> {
  const res = await apiFetch(path, { query });
  if (res.status === 401) redirect("/login");
  if (!res.ok) throw new ApiError(res.status, (await res.json().catch(() => null))?.message ?? res.statusText);
  return res.json() as Promise<T>;
}

/** Unit picked in the top bar; undefined means "all units". */
export async function selectedUnit(): Promise<string | undefined> {
  const v = (await cookies()).get(UNIT_COOKIE)?.value;
  return v && v !== "all" ? v : undefined;
}

// ---- response types (mirror apps/api) ----
export interface Session {
  userId: string;
  name: string;
  username: string;
  roleId: string;
  roleName: string;
  permissions: string[];
  homeUnitId: string;
  allUnits: boolean;
  /** null = may see every unit */
  unitId: string | null;
}
export interface Unit { id: string; code: string; name: string }
export interface Asset {
  id: string;
  assetNumber: string;
  unitId: string;
  area: string | null;
  owningDepartment: string | null;
  assetGroup: string | null;
  parentAssetNumber: string | null;
  wipAccountingClass: string | null;
  opmNumber: string | null;
  faAssetNumber: string | null;
  description: string | null;
  serialNumber: string | null;
  criticality: string | null;
  netBookValue: string | null;
  spec: Record<string, string>;
  masterSyncedAt: string | null;
  status: AssetStatus;
  employeeId: string | null;
  picName: string | null;
  picDepartment: string | null;
  location: string | null;
  condition: AssetCondition | null;
  accessories: string | null;
  deviceInfo: Record<string, unknown>;
  biosSerial: string | null;
  hostname: string | null;
  model: string | null;
  createdAt: string;
  updatedAt: string;
  createdByName: string | null;
  updatedByName: string | null;
  lastEventType: EventType | null;
  lastEventAt: string | null;
}
export interface AssetEvent {
  id: string;
  type: EventType;
  occurredAt: string;
  summary: string;
  meta: string | null;
  note: string | null;
  ticketNo: string | null;
  docStatus: EventDocStatus;
  correctsId: string | null;
  createdByName: string | null;
  assetNumber?: string;
  assetModel?: string | null;
}
export interface FileRecord { id: string; fileName: string; kind: string; createdAt: string }
export interface AssetDocument {
  id: string;
  docNumber: string;
  typeKey: string;
  typeLabel: string;
  status: DocumentStatus;
  docDate: string;
  eventId: string | null;
  isLegacy: boolean;
  files: FileRecord[];
}
export interface AuditEntry { id: string; title: string; at: string | null; result: string; scannedByName: string | null; note: string | null; location: string | null }
export interface PmEntry { id: string; campaignName: string; dueDate: string; plannedAt: string | null; status: string; finishedAt: string | null; overallCondition: string | null; technicianName: string | null }
export interface DashboardData {
  summary: {
    counts: Record<AssetStatus, number>;
    total: number;
    addedThisMonth: number;
    repairOver14Days: number;
    stockOver30Days: number;
    docsWaiting: number;
    lostThisYear: number;
    pmOverdue: number;
    pmDueIn30Days: number;
    usageByDepartment: { department: string; count: number }[];
  };
  recent: AssetEvent[];
}
export interface Person { id: string; fullName: string; department: string | null; unitId: string }
export interface DocumentRule { eventType: EventType; typeKey: string; label: string; prefix: string; required: boolean }
export interface DocumentListItem {
  id: string;
  docNumber: string;
  typeKey: string;
  typeLabel: string;
  status: DocumentStatus;
  docDate: string;
  createdAt: string;
  isLegacy: boolean;
  assetId: string | null;
  assetNumber: string | null;
  forName: string | null;
  version: number;
  latestFileId: string | null;
}
export interface DocumentList { items: DocumentListItem[]; total: number; waiting: number }
export interface DocumentTypeOption { id: string; key: string; label: string; prefix: string }
export interface ArchiveRow { fileName: string; assetNumber: string | null; typeLabel: string | null; docDate: string | null; result: "ready" | "saved" | "error"; message: string | null; docNumber: string | null }
export interface Campaign { id: string; unitId: string; name: string; startDate: string; endDate: string; windowDays: number; maxRevisions: number; intervalMonths: number; holidays: string[]; scheduleCount: number; doneCount: number }
export type ScheduleTab = "week" | "planned" | "agreed" | "done" | "overdue" | "all";
export interface ScheduleRow {
  id: string;
  assetId: string;
  assetNumber: string;
  description: string | null;
  model: string | null;
  picName: string | null;
  picDepartment: string | null;
  dueDate: string;
  windowStart: string;
  windowEnd: string;
  plannedAt: string | null;
  agreedWith: string | null;
  agreedVia: string | null;
  revisionCount: number;
  maxRevisions: number;
  status: string;
  technicianId: string | null;
  technicianName: string | null;
  finishedAt: string | null;
}
export interface ScheduleSummary { total: number; agreed: number; thisWeek: number; done: number; missed: number; overdue: number; weekStart: string; weekEnd: string; tabs: Record<ScheduleTab, number> }
export interface SchedulesView { campaigns: Campaign[]; campaign: Campaign | null; summary: ScheduleSummary | null; items: ScheduleRow[]; total: number }
export interface TemplateSummary { id: string; name: string; assetGroup: string | null; isActive: boolean; itemCount: number }
export interface ChecklistTemplateItem { id: string; templateId: string; sortOrder: number; itemGroup: string; label: string; checkType: "auto" | "manual"; autoKey: number | null; isActive: boolean }
export interface TemplateDetail { id: string; name: string; assetGroup: string | null; isActive: boolean; items: ChecklistTemplateItem[] }
export interface Guide { articleId: string; versionId: string; title: string; version: number; summary: string; steps: string[]; passCriteria: string | null; failCriteria: string | null; failAction: string | null; changeNote: string; createdAt: string; myVote: boolean | null }
export interface ChecklistItem { id: string; sortOrder: number; itemGroup: string; label: string; checkType: "auto" | "manual"; autoKey: number | null; result: { result: string; source: string; value: string | null; note: string | null } | null; guide: Guide | null }
export interface Finding { id: string; itemId: string | null; itemLabel: string | null; description: string; actionTaken: string | null; partReplaced: string | null; ticketNo: string | null; followUp: string | null; createdAt: string; createdByName: string | null }
export interface Revision { id: string; oldAt: string | null; newAt: string; requestedBy: string; counted: boolean; reason: string | null; createdAt: string; createdByName: string | null }
export interface ScheduleDetail extends ScheduleRow {
  unitId: string;
  unitCode: string;
  campaignId: string;
  campaignName: string;
  intervalMonths: number;
  holidays: string[];
  templateName: string;
  estMinutes: number;
  agreedAt: string | null;
  startedAt: string | null;
  overallCondition: string | null;
  signedByName: string | null;
  signedAt: string | null;
  nextDueDate: string | null;
  location: string | null;
  revisions: Revision[];
  items: ChecklistItem[];
  findings: Finding[];
  photos: (FileRecord & { kind: string })[];
  report: { receivedAt: string; matchedBy: string | null; itemCount: number } | null;
  /** The signed-report document made when the PM is finished; missing when the rules don't ask for one. */
  reportDocument?: { id: string; docNumber: string; status: DocumentStatus } | null;
}
export interface ImportIssue { row: number | null; level: "error" | "warning" | "info"; message: string }
export interface ImportReport { dryRun: boolean; total: number; inserted: number; updated: number; skipped: number; assigned: number; issues: ImportIssue[] }
export interface RecordOptions { rules: DocumentRule[]; numbers: Record<string, string>; locations: string[]; units: { id: string; name: string }[]; employees: EmployeeOption[]; departments: string[]; spares: { assetNumber: string; hostname: string | null; description: string | null }[] }

/** Current user, or redirect to /login. Cached per request. */
export const requireSession = cache(async (): Promise<Session> => {
  const { user } = await api<{ user: Session }>("/auth/me");
  return user;
});

export const getUnits = cache(() => api<Unit[]>("/units"));

/** Session for a page that needs a permission; others are sent home. */
export async function requireCan(permission: string): Promise<Session> {
  const session = await requireSession();
  if (!session.permissions.includes(permission)) redirect("/");
  return session;
}

/**
 * requireCan plus the page's data, asked for at the same time instead of one after the other. The permission check still
 * comes first: without access the user is sent home, whatever the data call answered.
 */
export async function requireWith<T>(permission: string | null, load: () => Promise<T>): Promise<[Session, T]> {
  const data = load();
  data.catch(() => {}); // reported below, once the session is known to be fine
  const session = await (permission ? requireCan(permission) : requireSession());
  return [session, await data];
}

/** Write call that reports API validation messages instead of throwing. */
export async function apiWrite<T = unknown>(
  method: "POST" | "PUT" | "PATCH" | "DELETE",
  path: string,
  json?: unknown,
  extraHeaders?: Record<string, string>,
): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  const res = await apiFetch(path, {
    method,
    headers: { ...extraHeaders, ...(json === undefined ? {} : { "content-type": "application/json" }) },
    body: json === undefined ? undefined : JSON.stringify(json),
  }).catch(() => null);
  if (!res) return { ok: false, error: "Server tidak bisa dihubungi. Coba lagi sebentar." };
  if (res.status === 401) redirect("/login");
  const data = await res.json().catch(() => null);
  if (!res.ok) return { ok: false, error: data?.message ?? "Permintaan gagal" };
  return { ok: true, data: data as T };
}

// ---- master data ----
export interface Page<T> { items: T[]; total: number }
export interface ManagedUser {
  id: string;
  username: string;
  email: string | null;
  fullName: string;
  department: string | null;
  isActive: boolean;
  lockedUntil: string | null;
  roleId: string;
  roleName: string;
  roleAllUnits: boolean;
  unitId: string;
  unitName: string;
  lastLoginAt: string | null;
  createdAt: string;
}
export interface Role {
  id: string;
  name: string;
  description: string | null;
  allUnits: boolean;
  isSystem: boolean;
  permissions: string[];
  userCount: number;
}
export interface RoleOption { id: string; name: string; description: string | null; allUnits: boolean }
export interface UnitDetail extends Unit {
  note: string | null;
  isActive: boolean;
  userCount: number;
  assetCount: number;
  createdAt: string;
}
export interface PermissionCatalog {
  menus: { id: string; key: string; label: string; group: string; sortOrder: number; actions: string[] }[];
  actions: string[];
}

// ---------------------------------------------------------------- knowledge base

export type KbStatus = "published" | "draft" | "review";
export interface KbArticleRow {
  id: string;
  slug: string;
  title: string;
  kind: string;
  status: KbStatus;
  checklistItemId: string | null;
  checklistLabel: string | null;
  assetGroups: string[];
  tags: string[];
  aiUsable: boolean;
  reviewEveryMonths: number;
  reviewedAt: string | null;
  version: number | null;
  currentVersionId: string | null;
  publishedAt: string | null;
  helpfulRate: number | null;
  feedbackCount: number;
  dueForReview: boolean;
}
export interface KbVersion {
  id: string;
  version: number;
  summary: string;
  steps: string[];
  passCriteria: string | null;
  failCriteria: string | null;
  failAction: string | null;
  defaultFollowUp: string | null;
  estMinutes: number | null;
  changeNote: string;
  createdAt: string;
  createdByName: string | null;
}
export interface KbArticleDetail extends KbArticleRow { versions: KbVersion[] }
export interface KbChecklistOption { id: string; label: string; itemGroup: string; templateName: string; autoKey: number | null; guideArticleId: string | null; guideTitle: string | null }
export interface KbStats { published: number; withoutGuide: number; activeItems: number; dueForReview: number; helpfulRate: number | null; feedbackCount: number; kinds: Record<string, number> }

// ---------------------------------------------------------------- physical audit

export type AuditResult = "pending" | "found" | "wrong_location" | "missing";
export interface AuditCounts { total: number; found: number; wrongLocation: number; missing: number; pending: number }
export interface AuditSummary { id: string; title: string; location: string | null; startedAt: string; finishedAt: string | null; createdByName: string | null; counts: AuditCounts }
export interface AuditItem {
  id: string;
  assetId: string;
  assetNumber: string;
  description: string | null;
  model: string | null;
  picName: string | null;
  assetLocation: string | null;
  result: AuditResult;
  scannedAt: string | null;
  scannedByName: string | null;
  note: string | null;
  /** A change was recorded for this asset after the audit marked it. */
  followedUp?: boolean;
}
/** `matching` = items in this filter, `items` = one page of them. */
export interface AuditDetail extends AuditSummary { items: AuditItem[]; matching: number; page: number; toFollow: { count: number; first: AuditResult | null } }
export interface AuditCandidate {
  id: string;
  assetNumber: string;
  description: string | null;
  model: string | null;
  assetGroup: string | null;
  location: string | null;
  picName: string | null;
  picDepartment: string | null;
}

// ---------------------------------------------------------------- BitLocker database

export interface BitlockerRow {
  id: string;
  assetId: string;
  assetNumber: string;
  description: string | null;
  hostname: string | null;
  picName: string | null;
  drive: string;
  keyId: string | null;
  lastSeenAt: string;
  isCurrent: boolean;
  lastViewedAt: string | null;
  lastViewedBy: string | null;
}
export interface BitlockerViewRow {
  id: string;
  assetNumber: string;
  hostname: string | null;
  drive: string;
  keyId: string | null;
  viewedBy: string | null;
  viewedAt: string;
}

// ---------------------------------------------------------------- MAC addresses

export interface MacRow {
  id: string;
  assetId: string | null;
  assetNumber: string | null;
  hostname: string | null;
  picName: string | null;
  unitId: string;
  mac: string;
  activeMac: string | null;
  isRandom: boolean;
  adapter: string | null;
  lastIp: string | null;
  source: "pm" | "manual";
  note: string | null;
  lastSeenAt: string | null;
}
export interface NetworkHost { id: string; assetNumber: string; hostname: string | null; unitId: string }

// ---------------------------------------------------------------- employees

/** One line in the asset search of "Catat perubahan". */
export interface AssetSuggestion { assetNumber: string; about: string }

export interface EmployeeRef { id: string; unitId: string; fullName: string; employeeNo: string | null; department: string | null; isActive: boolean }
/** Suggested in forms; `holding` = asset numbers, empty without assets.view. */
export interface EmployeeOption extends EmployeeRef { unitCode: string; holding: string[] }
export interface EmployeeRow extends EmployeeRef {
  unitCode: string;
  jobTitle: string | null;
  note: string | null;
  assetCount: number;
  emailCount: number;
}
export interface EmployeeDetail {
  employee: EmployeeRow;
  assets: { id: string; assetNumber: string; model: string | null; hostname: string | null; status: AssetStatus }[];
  emails: { id: string; address: string; kind: EmailKind; isActive: boolean }[];
  licenses: { id: string; name: string; via: string | null }[];
}
export interface EmployeeOptions { departments: string[]; jobTitles?: string[]; employees: EmployeeOption[] }

// ---------------------------------------------------------------- office email accounts

export type EmailKind = "personal" | "shared";
export interface EmailRow {
  id: string;
  unitId: string;
  unitCode: string;
  address: string;
  kind: EmailKind;
  employeeId: string | null;
  employeeName: string | null;
  department: string | null;
  employeeActive: boolean | null;
  isActive: boolean;
  note: string | null;
  licenses: string[];
}

// ---------------------------------------------------------------- licences

export type LicenseCategory = "software" | "email";
export type LicenseTarget = "asset" | "employee" | "email";
export interface LicenseRow {
  id: string;
  unitId: string;
  unitCode: string;
  name: string;
  vendor: string | null;
  category: LicenseCategory;
  target: LicenseTarget;
  seats: number;
  used: number;
  toRelease: number;
  startDate: string | null;
  expiresAt: string | null;
  daysLeft: number | null;
  contractNo: string | null;
  note: string | null;
}
export interface LicenseAssignment {
  id: string;
  assetId: string | null;
  assetNumber: string | null;
  hostname: string | null;
  emailId: string | null;
  address: string | null;
  employeeId: string | null;
  employeeName: string | null;
  department: string | null;
  toRelease: boolean;
  createdAt: string;
}
/** On the asset page. */
export interface AssetLicense { id: string; name: string; expiresAt: string | null; daysLeft: number | null }
export interface LicenseDetail { license: LicenseRow; assignments: LicenseAssignment[] }
export interface LicenseOptions extends EmployeeOptions { candidates: { id: string; label: string; holder: string | null }[] }

// ---------------------------------------------------------------- laptop brands & types

export interface LaptopModel {
  id: string;
  brand: string;
  name: string;
  note: string | null;
  total: number;
  inUse: number;
  available: number;
  repair: number;
  gone: number;
}

// ---------------------------------------------------------------- reports

export interface ReportOverview {
  campaigns: { id: string; name: string; startDate: string; endDate: string }[];
  selected: { id: string; name: string } | null;
  compliance: { total: number; onTime: number; late: number; overdue: number; open: number; cancelled: number };
  ages: { lt3: number; mid: number; gt5: number; unknown: number };
  oldest: { assetNumber: string; model: string | null; year: number; age: number; picName: string | null; group: string | null }[];
  refresh: { group: string | null; count: number }[];
  problems: { assetNumber: string; model: string | null; findings: number; lastAt: string | null; lastDescription: string | null }[];
  items: { label: string; group: string; count: number }[];
}
