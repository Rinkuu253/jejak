import type { RecoveryKey } from "../domain/bitlocker";
import type { NetworkCard } from "../domain/network";
import type { AssetState, EventType } from "../domain/asset";
import type { DocMode } from "../domain/documents";
import type { MenuDef } from "../domain/permissions";
import type { AssetCondition, AssetStatus, AttachmentKind, DocumentStatus, EmailKind, EventDocStatus, LicenseCategory, LicenseTarget } from "../domain/values";

export interface Session {
  userId: string;
  name: string;
  username: string;
  roleId: string;
  roleName: string;
  permissions: string[];
  /** The user's own unit (users.unit_id). */
  homeUnitId: string;
  allUnits: boolean;
  /** null = may see every unit; otherwise pinned to homeUnitId. */
  unitId: string | null;
}

// ---------------------------------------------------------------- auth (outside RLS, via SECURITY DEFINER functions)

export interface LoginRecord {
  id: string;
  passwordHash: string;
  isActive: boolean;
  unitActive: boolean;
  allUnits: boolean;
}

/** What a session token says. Tokens from before session versions have version 0 and no id. */
export interface TokenClaims {
  userId: string;
  version: number;
  id: string | null;
  expiresAt: Date;
}

export interface AuthGateway {
  findLogin(login: string): Promise<LoginRecord | null>;
  /** Counts one password attempt before the password is checked. Returns the seconds to wait; 0 = go ahead. */
  beginAttempt(account: string, ip: string | null): Promise<number>;
  /** Takes the attempt back after the right password and returns the account's session version. */
  attemptSucceeded(userId: string, ip: string | null): Promise<number>;
  findSession(claims: Pick<TokenClaims, "userId" | "version" | "id">): Promise<Session | null>;
  revokeToken(id: string, expiresAt: Date): Promise<void>;
}

// ---------------------------------------------------------------- master data

export interface UnitRecord { id: string; code: string; name: string }
export interface UnitDetail extends UnitRecord { note: string | null; isActive: boolean; userCount: number; assetCount: number; createdAt: Date }
export interface UnitInputData { code: string; name: string; note: string | null; isActive: boolean }

export type Menu = MenuDef & { id: string };

export interface RoleRecord {
  id: string;
  name: string;
  description: string | null;
  allUnits: boolean;
  isSystem: boolean;
  permissions: string[];
  userCount: number;
}
export type RoleInputData = Pick<RoleRecord, "name" | "description" | "allUnits" | "permissions">;

export interface ManagedUser {
  id: string;
  username: string;
  email: string | null;
  fullName: string;
  department: string | null;
  isActive: boolean;
  lockedUntil: Date | null;
  roleId: string;
  roleName: string;
  roleAllUnits: boolean;
  unitId: string;
  unitName: string;
  lastLoginAt: Date | null;
  createdAt: Date;
}
export interface UserFilter { q?: string; roleId?: string; unitId?: string; status?: "active" | "inactive"; page: number; pageSize: number }
export interface NewUser {
  username: string;
  email: string | null;
  fullName: string;
  department: string | null;
  passwordHash: string;
  roleId: string;
  unitId: string;
  isActive: boolean;
}
export type UserPatch = Partial<Omit<NewUser, "passwordHash">> & { passwordHash?: string; unlock?: boolean; endSessions?: boolean };
export interface Person { id: string; fullName: string; department: string | null; unitId: string }

// ---------------------------------------------------------------- assets

export interface AssetRecord {
  id: string;
  assetNumber: string;
  unitId: string;
  // master data (import only)
  area: string | null;
  owningDepartment: string | null;
  assetGroup: string | null;
  parentAssetId: string | null;
  /** The parent's number, for display. */
  parentAssetNumber: string | null;
  wipAccountingClass: string | null;
  opmNumber: string | null;
  faAssetNumber: string | null;
  description: string | null;
  serialNumber: string | null;
  criticality: string | null;
  netBookValue: string | null;
  spec: Record<string, string>;
  masterSyncedAt: Date | null;
  // internal state (changed through events)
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
  /** "Dell Latitude 5440" from the master spec, else the device check. */
  model: string | null;
  createdAt: Date;
  updatedAt: Date;
  createdByName: string | null;
  updatedByName: string | null;
  lastEventType: EventType | null;
  lastEventAt: Date | null;
}

export interface AssetFilter {
  unitId?: string;
  status?: AssetStatus;
  q?: string;
  assetGroup?: string;
  department?: string;
  location?: string;
  laptopModelId?: string;
  page: number;
  pageSize: number;
}

export interface EventRecord {
  id: string;
  assetId: string;
  type: EventType;
  occurredAt: Date;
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

export interface FileRecord { id: string; fileName: string; kind: AttachmentKind; createdAt: Date }

export interface DocumentRecord {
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

export interface DocumentListItem {
  id: string;
  docNumber: string;
  typeKey: string;
  typeLabel: string;
  status: DocumentStatus;
  docDate: string;
  createdAt: Date;
  isLegacy: boolean;
  assetId: string | null;
  assetNumber: string | null;
  /** Who the paper is for: the PIC in the event's snapshot. */
  forName: string | null;
  /** Highest scan version uploaded so far (0 = none). */
  version: number;
  latestFileId: string | null;
}
export interface DocumentFilter { id?: string; unitId?: string; status?: DocumentStatus; q?: string; typeKey?: string; page: number; pageSize: number }
/** What an upload needs to know about a document. */
export interface DocumentTarget { id: string; docNumber: string; status: DocumentStatus; unitId: string; unitCode: string; eventId: string | null; assetId: string | null; assetNumber: string | null; docDate: string }
export interface DocumentType { id: string; key: string; label: string; prefix: string }

export interface DocumentRule { eventType: EventType; docTypeId: string; typeKey: string; label: string; prefix: string; required: boolean }

export interface AuditRecord { id: string; title: string; at: Date | null; result: string; scannedByName: string | null; note: string | null; location: string | null }
export interface PmRecord { id: string; campaignName: string; dueDate: string; plannedAt: Date | null; status: string; finishedAt: Date | null; overallCondition: string | null; technicianName: string | null }

export interface Upload { storageKey: string; fileName: string; mimeType: string; sizeBytes: number }

export interface RecordEventCommand {
  asset: AssetRecord;
  type: EventType;
  occurredAt: Date;
  before: AssetState;
  next: AssetState;
  details?: Record<string, string>;
  note: string | null;
  ticketNo: string | null;
  correctsId: string | null;
  /** Handover only: the unit the asset moves to. Empty keeps its unit. */
  unitId?: string | null;
  userId: string;
  rule: DocumentRule | null;
  docMode: DocMode;
  files: { signed: Upload[]; photos: Upload[]; other: Upload[] };
}

export interface ImportIssue { row: number | null; level: "error" | "warning" | "info"; message: string }
export interface ImportReport {
  dryRun: boolean;
  /** Data rows read from the file. */
  total: number;
  inserted: number;
  updated: number;
  skipped: number;
  /** New assets handed to a PIC from the file. */
  assigned: number;
  issues: ImportIssue[];
}
export interface StartingState { employeeId: string | null; unitId: string; location?: string; condition?: string; accessories?: string; /** History note; defaults to the Excel import one. */ note?: string }

// ---------------------------------------------------------------- preventive maintenance

export interface CampaignRecord {
  id: string;
  unitId: string;
  name: string;
  startDate: string;
  endDate: string;
  windowDays: number;
  maxRevisions: number;
  intervalMonths: number;
  holidays: string[];
  scheduleCount: number;
  doneCount: number;
}
export interface CampaignInput {
  unitId: string;
  name: string;
  startDate: string;
  endDate: string;
  windowDays: number;
  maxRevisions: number;
  intervalMonths: number;
  holidays: string[];
}

export const SCHEDULE_TABS = ["week", "planned", "agreed", "done", "overdue", "all"] as const;
export type ScheduleTab = (typeof SCHEDULE_TABS)[number];
export interface ScheduleFilter { campaignId: string; tab: ScheduleTab; q?: string; page: number; pageSize: number }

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
  plannedAt: Date | null;
  agreedWith: string | null;
  agreedVia: string | null;
  revisionCount: number;
  maxRevisions: number;
  status: string;
  technicianId: string | null;
  technicianName: string | null;
  finishedAt: Date | null;
}
export interface ScheduleSummary {
  total: number;
  agreed: number;
  thisWeek: number;
  done: number;
  missed: number;
  overdue: number;
  weekStart: string;
  weekEnd: string;
  tabs: Record<ScheduleTab, number>;
}
export interface RevisionRecord { id: string; oldAt: Date | null; newAt: Date; requestedBy: string; counted: boolean; reason: string | null; createdAt: Date; createdByName: string | null }
export interface GuideRecord {
  articleId: string;
  versionId: string;
  title: string;
  version: number;
  summary: string;
  steps: string[];
  passCriteria: string | null;
  failCriteria: string | null;
  failAction: string | null;
  changeNote: string;
  createdAt: Date;
  myVote: boolean | null;
}
export interface ChecklistRow {
  id: string;
  sortOrder: number;
  itemGroup: string;
  label: string;
  checkType: "auto" | "manual";
  autoKey: number | null;
  result: { result: string; source: string; value: string | null; note: string | null } | null;
  guide: GuideRecord | null;
}
export interface FindingRecord {
  id: string;
  itemId: string | null;
  itemLabel: string | null;
  description: string;
  actionTaken: string | null;
  partReplaced: string | null;
  ticketNo: string | null;
  followUp: string | null;
  createdAt: Date;
  createdByName: string | null;
}
export interface ScheduleDetail extends ScheduleRow {
  unitId: string;
  unitCode: string;
  unitName?: string;
  serialNumber?: string | null;
  hostname?: string | null;
  biosSerial?: string | null;
  spec?: Record<string, string>;
  deviceInfo?: Record<string, unknown>;
  campaignId: string;
  campaignName: string;
  intervalMonths: number;
  holidays: string[];
  templateName: string;
  estMinutes: number;
  agreedAt: Date | null;
  startedAt: Date | null;
  overallCondition: string | null;
  signedByName: string | null;
  signedAt: Date | null;
  nextDueDate: string | null;
  location: string | null;
  revisions: RevisionRecord[];
  items: ChecklistRow[];
  findings: FindingRecord[];
  /** storageKey/mimeType are for server-side use (PDF photos) and are stripped before the API responds. */
  photos: (FileRecord & { kind: string; storageKey?: string; mimeType?: string })[];
  report: { receivedAt: Date; matchedBy: string | null; itemCount: number } | null;
  /** Signed-report document created when the PM finishes (only when the document rules ask for one). */
  reportDocument: { id: string; docNumber: string; status: string } | null;
}
export type SchedulePatch = Partial<{
  agreedWith: string | null;
  agreedVia: string | null;
  agreedAt: Date | null;
  technicianId: string | null;
  status: string;
  startedAt: Date;
  finishedAt: Date;
  overallCondition: string;
  signedByName: string | null;
  signedAt: Date | null;
  nextDueDate: string;
}>;
export interface FindingInput { itemId: string | null; description: string; actionTaken: string | null; partReplaced: string | null; ticketNo: string | null; followUp: string | null }

export interface TemplateSummary {
  id: string;
  name: string;
  assetGroup: string | null;
  isActive: boolean;
  itemCount: number;
}

export interface ChecklistTemplateItem {
  id: string;
  templateId: string;
  sortOrder: number;
  itemGroup: string;
  label: string;
  checkType: "auto" | "manual";
  autoKey: number | null;
  isActive: boolean;
}

export interface TemplateDetail {
  id: string;
  name: string;
  assetGroup: string | null;
  isActive: boolean;
  items: ChecklistTemplateItem[];
}

export interface PmRepository {
  campaigns(unitId?: string): Promise<CampaignRecord[]>;
  campaign(id: string): Promise<CampaignRecord | null>;
  createCampaign(c: CampaignInput, by: string): Promise<string>;
  /** pm_generate(): spreads one schedule per asset over the working days. */
  generate(campaignId: string, perDay: number): Promise<number>;
  hasTemplate(): Promise<boolean>;
  templates(): Promise<TemplateSummary[]>;
  template(id: string): Promise<TemplateDetail | null>;
  createTemplate(input: { name: string; assetGroup?: string | null; copyFromId?: string }): Promise<string>;
  updateTemplate(id: string, patch: { name?: string; assetGroup?: string | null; isActive?: boolean }): Promise<void>;
  deleteTemplate(id: string): Promise<{ deleted: boolean; deactivated: boolean }>;
  addItem(templateId: string, item: { itemGroup: string; label: string; checkType: "auto" | "manual"; autoKey?: number | null; sortOrder?: number }): Promise<string>;
  updateItem(itemId: string, patch: { itemGroup?: string; label?: string; checkType?: "auto" | "manual"; autoKey?: number | null; sortOrder?: number; isActive?: boolean }): Promise<void>;
  /** Deactivates instead of deleting when a schedule's locked checklist uses the item. */
  deleteItem(itemId: string): Promise<{ deleted: boolean; deactivated: boolean }>;
  reorderItems(templateId: string, itemIds: string[]): Promise<void>;
  assetGroups(): Promise<string[]>;
  /** Planned/agreed schedules whose window has passed become "overdue". */
  markOverdue(): Promise<void>;
  summary(campaignId: string): Promise<ScheduleSummary>;
  schedules(f: ScheduleFilter): Promise<{ items: ScheduleRow[]; total: number }>;
  schedule(id: string, userId: string): Promise<ScheduleDetail | null>;
  /** pm_reschedule(): window, weekend/holiday and revision-limit rules. */
  reschedule(id: string, newAt: Date, requestedBy: string, reason: string | null, by: string): Promise<void>;
  update(id: string, patch: SchedulePatch): Promise<void>;
  setResult(s: { id: string; unitId: string }, itemId: string, r: { result: string; source: "auto" | "manual"; value: string | null; note: string | null; guideVersionId?: string | null }, by: string): Promise<void>;
  saveDeviceReport(s: { id: string | null; unitId: string; assetId: string }, r: { assetNumber: string | null; hostname: string | null; biosSerial: string | null; matchedBy: string; payload: unknown }, by: string): Promise<void>;
  updateAssetDevice(assetId: string, d: { deviceInfo: Record<string, unknown>; biosSerial: string | null; hostname: string | null }, by: string): Promise<void>;
  addFinding(s: { id: string; unitId: string }, f: FindingInput, by: string): Promise<string>;
  updateFinding(scheduleId: string, findingId: string, f: Partial<FindingInput>): Promise<boolean>;
  deleteFinding(scheduleId: string, findingId: string): Promise<boolean>;
  addPhotos(s: { id: string; unitId: string; assetId: string }, kind: "pm_photo_before" | "pm_photo_after", files: Upload[], by: string): Promise<void>;
  /** Writes the "Maintenance" entry in the asset's history; returns the event id. */
  recordMaintenanceEvent(s: { assetId: string; unitId: string }, note: string, by: string): Promise<string>;
  /** Numbered PM report waiting for signature, when document_rules says it is required. */
  createReport(s: { id: string; unitId: string }, eventId: string, rule: DocumentRule, by: string): Promise<string>;
  feedback(s: { id: string; unitId: string }, articleId: string, versionId: string, helpful: boolean, userId: string): Promise<void>;
}

export interface DashboardSummary {
  counts: Record<AssetStatus, number>;
  total: number;
  addedThisMonth: number;
  repairOver14Days: number;
  stockOver30Days: number;
  docsWaiting: number;
  lostThisYear: number;
  /** PM schedules past their due date and not finished. */
  pmOverdue: number;
  /** PM schedules not finished yet, due within the next 30 days (including overdue ones are excluded). */
  pmDueIn30Days: number;
  usageByDepartment: { department: string; count: number }[];
}

// ---------------------------------------------------------------- repositories (bound to one scoped transaction)

export interface UnitRepository {
  list(onlyId?: string | null): Promise<UnitRecord[]>;
  get(id: string): Promise<UnitDetail | null>;
  details(onlyId?: string | null): Promise<UnitDetail[]>;
  create(u: UnitInputData): Promise<string>;
  update(id: string, u: UnitInputData): Promise<void>;
  remove(id: string): Promise<void>;
}
export interface RoleRepository {
  menus(): Promise<Menu[]>;
  list(): Promise<RoleRecord[]>;
  get(id: string): Promise<RoleRecord | null>;
  create(r: RoleInputData): Promise<string>;
  update(id: string, r: RoleInputData): Promise<void>;
  remove(id: string): Promise<void>;
}
export interface UserRepository {
  list(f: UserFilter): Promise<{ items: ManagedUser[]; total: number }>;
  get(id: string): Promise<ManagedUser | null>;
  create(u: NewUser): Promise<string>;
  update(id: string, patch: UserPatch): Promise<void>;
  remove(id: string): Promise<void>;
  people(unitId?: string): Promise<Person[]>;
  /** Active user by username or email (case-insensitive). */
  findByLogin(login: string): Promise<Person | null>;
  person(id: string): Promise<Person | null>;
}
export interface AssetRepository {
  search(f: AssetFilter): Promise<{ items: AssetRecord[]; total: number; counts: Record<string, number> }>;
  findByNumber(assetNumber: string): Promise<AssetRecord | null>;
  findByNumberOrSerial(q: string, unitId?: string): Promise<AssetRecord | null>;
  facets(unitId?: string): Promise<{ groups: string[]; departments: string[]; locations: string[] }>;
  locations(unitId?: string): Promise<string[]>;
  /** In stock and ready to lend out. */
  spares(unitId: string): Promise<{ assetNumber: string; hostname: string | null; description: string | null }[]>;
  /** Changes an asset's number (a label only: every link uses the asset id). */
  renumber(assetId: string, to: string): Promise<void>;
}
export interface EventRepository {
  listForAsset(assetId: string): Promise<EventRecord[]>;
  recent(unitId: string | undefined, limit: number): Promise<EventRecord[]>;
  belongsTo(eventId: string, assetId: string): Promise<boolean>;
  /** Event + asset update + document + attachments, in the caller's transaction. */
  record(cmd: RecordEventCommand): Promise<{ eventId: string; documentNumber: string | null }>;
}
export interface DocumentFullDetail {
  id: string;
  docNumber: string;
  docDate: string;
  status: DocumentStatus;
  generatedKey: string | null;
  pmScheduleId: string | null;
  eventId: string | null;
  isLegacy: boolean;
  createdAt: Date;
  completedAt: Date | null;
  unit: { id: string; name: string; code: string };
  type: { id: string; key: string; label: string; prefix: string; needsSignature: boolean };
  creator: { id: string; fullName: string; username: string; department: string | null };
  event?: {
    id: string;
    eventType: EventType;
    occurredAt: Date;
    ticketNo: string | null;
    note: string | null;
    beforeState: Record<string, unknown> | null;
    afterState: Record<string, unknown> | null;
  } | null;
  asset?: {
    id: string;
    assetNumber: string;
    description: string | null;
    serialNumber: string | null;
    model: string | null;
    spec: Record<string, string>;
    location: string | null;
    condition: AssetCondition | null;
    accessories: string | null;
    picName: string | null;
    picDepartment: string | null;
  } | null;
  recipient?: {
    fullName: string;
    department: string | null;
  } | null;
}

export interface DocumentRepository {
  rules(): Promise<DocumentRule[]>;
  /** The number the next document of each prefix would get this month, without taking it. */
  peekNumbers(unitId: string, at: Date): Promise<Record<string, string>>;
  listForAsset(assetId: string): Promise<{ documents: DocumentRecord[]; files: FileRecord[] }>;
  file(id: string): Promise<{ storageKey: string; fileName: string; documentId: string | null } | null>;
  list(f: DocumentFilter): Promise<{ items: DocumentListItem[]; total: number; waiting: number }>;
  target(id: string): Promise<DocumentTarget | null>;
  fullDetail(id: string): Promise<DocumentFullDetail | null>;
  setGeneratedKey(id: string, key: string): Promise<void>;
  findByPmScheduleId(pmScheduleId: string): Promise<{ id: string; docNumber: string; docDate: string } | null>;
  /** Adds a new scan version; earlier versions are kept and marked replaced. */
  addScans(doc: DocumentTarget, files: Upload[], by: string): Promise<number>;
  types(): Promise<DocumentType[]>;
  setRuleRequired(eventType: string, required: boolean): Promise<boolean>;
  /** Old paper archive: a complete document without an event, linked to the asset through its scan. */
  createLegacy(d: { unitId: string; assetId: string; docTypeId: string; prefix: string; assetNumber: string; docDate: string; by: string; upload: Upload }): Promise<string>;
}
export interface AssetHistoryRepository {
  audits(assetId: string): Promise<AuditRecord[]>;
  maintenance(assetId: string): Promise<PmRecord[]>;
}
export interface AssetImportRepository {
  /** Asset numbers this session can see, with their ids. */
  existing(numbers: string[]): Promise<Map<string, { id: string; unitId: string }>>;
  /** Fills asset_master_import (only visible inside the caller's transaction). */
  stage(rows: Record<string, string | null>[]): Promise<void>;
  /** import_asset_master(): insert / update / skip. */
  run(by: string): Promise<{ inserted: number; updated: number; skipped: number }>;
  /** History-recorded starting PIC / location / condition for an asset that was just registered. */
  setStartingState(assetId: string, by: string, state: StartingState): Promise<void>;
  /** import_asset_master only sets a parent, never clears one; the edit form needs to. */
  clearParent(assetId: string): Promise<void>;
  /** Rows for "Unduh Excel": master columns + current state, keyed like the template columns. */
  exportRows(unitId?: string): Promise<Record<string, string | null>[]>;
}
export interface DashboardRepository {
  summary(unitId?: string): Promise<DashboardSummary>;
}

/* ---------------------------------------------------------------- knowledge base */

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
  publishedAt: Date | null;
  helpfulRate: number | null;
  feedbackCount: number;
  dueForReview: boolean;
}
export interface KbFilter { kind?: string; status?: KbStatus; q?: string; page: number; pageSize: number }
export interface KbVersionRecord {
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
  createdAt: Date;
  createdByName: string | null;
}
export interface KbArticleDetail extends KbArticleRow { versions: KbVersionRecord[] }
export interface KbChecklistOption { id: string; label: string; itemGroup: string; templateName: string; autoKey: number | null; guideTitle: string | null; guideArticleId: string | null }
export interface KbStats { published: number; withoutGuide: number; activeItems: number; dueForReview: number; helpfulRate: number | null; feedbackCount: number; /** Guides per kind, all statuses; key "" is the total. */ kinds: Record<string, number> }
export interface KbPayload {
  summary: string;
  steps: string[];
  passCriteria: string | null;
  failCriteria: string | null;
  failAction: string | null;
  defaultFollowUp: string | null;
  estMinutes: number | null;
}
export interface KbMeta {
  title: string;
  kind: string;
  checklistItemId: string | null;
  assetGroups: string[];
  tags: string[];
  aiUsable: boolean;
  reviewEveryMonths: number;
}
export interface KbRepository {
  list(f: KbFilter): Promise<{ items: KbArticleRow[]; total: number }>;
  stats(): Promise<KbStats>;
  detail(id: string): Promise<KbArticleDetail | null>;
  checklistOptions(): Promise<KbChecklistOption[]>;
  /** Id of a published article already linked to this checklist item, other than `exceptId`. */
  linkedArticle(checklistItemId: string, exceptId?: string): Promise<{ id: string; title: string } | null>;
  createArticle(slug: string, meta: KbMeta): Promise<string>;
  updateMeta(id: string, meta: KbMeta): Promise<void>;
  /** kb_publish(): appends a version (append-only) and makes it current. */
  /** Publishing also counts as the review: reviewed_at becomes today. */
  publish(id: string, payload: KbPayload, changeNote: string, by: string): Promise<string>;
}

/* ---------------------------------------------------------------- physical audit */

export type AuditResult = "pending" | "found" | "wrong_location" | "missing";
export interface AuditCounts { total: number; found: number; wrongLocation: number; missing: number; pending: number }
export interface AuditSummary {
  id: string;
  title: string;
  location: string | null;
  startedAt: Date;
  finishedAt: Date | null;
  createdByName: string | null;
  counts: AuditCounts;
}
export interface AuditItemRecord {
  id: string;
  assetId: string;
  assetNumber: string;
  description: string | null;
  model: string | null;
  picName: string | null;
  assetLocation: string | null;
  result: AuditResult;
  scannedAt: Date | null;
  scannedByName: string | null;
  note: string | null;
  /** A change was recorded for this asset after the audit marked it "beda lokasi" or "tidak ada". */
  followedUp: boolean;
}
/** One page of an audit's items; without `page` all of them. */
export interface AuditItemFilter { result?: AuditResult; q?: string; page?: number; pageSize: number }
/** `matching` = items in the filter over all pages; `toFollow` = differences not yet recorded on their asset. */
export interface AuditDetail extends AuditSummary { items: AuditItemRecord[]; matching: number; page: number; toFollow: { count: number; first: AuditResult | null } }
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
export interface AuditRepository {
  list(unitId?: string): Promise<AuditSummary[]>;
  /** Just enough to see that it exists and whether it is still open. */
  head(id: string): Promise<{ id: string; finishedAt: Date | null } | null>;
  detail(id: string, filter: AuditItemFilter): Promise<AuditDetail | null>;
  /** Non-disposed assets of the unit, for picking what goes into a new audit. */
  candidates(unitId: string): Promise<AuditCandidate[]>;
  /** Snapshot of the non-disposed assets in the unit (all, or only `assetIds`), all `pending`. */
  create(unitId: string, input: { title: string; location: string | null; assetIds: string[] | null }, by: string): Promise<{ id: string; count: number }>;
  /** Marks the asset (by number) in this audit. Assets not in the snapshot are added, and reported as such. */
  mark(auditId: string, assetNumber: string, result: AuditResult, note: string | null, by: string): Promise<{ inAudit: boolean; assetNumber: string } | null>;
  setFinished(id: string, finished: boolean): Promise<void>;
}

/* ---------------------------------------------------------------- reports */

export interface ComplianceCounts { total: number; onTime: number; late: number; overdue: number; open: number; cancelled: number }
export interface ScheduleExportRow {
  dueDate: string;
  windowStart: string;
  windowEnd: string;
  plannedAt: Date | null;
  status: string;
  overallCondition: string | null;
  finishedAt: Date | null;
  technicianName: string | null;
  assetNumber: string;
  assetDescription: string | null;
  model: string | null;
  location: string | null;
  unitName: string;
  picName: string | null;
  picDepartment: string | null;
  reportNumber: string | null;
}
export interface ReportRepository {
  compliance(campaignId: string | null): Promise<ComplianceCounts>;
  ageBuckets(): Promise<{ lt3: number; mid: number; gt5: number; unknown: number }>;
  oldestAssets(limit: number): Promise<{ assetNumber: string; model: string | null; year: number; age: number; picName: string | null; group: string | null }[]>;
  groupsDueForRefresh(): Promise<{ group: string | null; count: number }[]>;
  problemAssets(campaignId: string | null, limit: number): Promise<{ assetNumber: string; model: string | null; findings: number; lastAt: Date | null; lastDescription: string | null }[]>;
  problemItems(campaignId: string | null, limit: number): Promise<{ label: string; group: string; count: number }[]>;
  scheduleRows(campaignId: string): Promise<ScheduleExportRow[]>;
}

// ---------------------------------------------------------------- BitLocker database

export interface BitlockerFilter { unitId?: string; q?: string; page: number; pageSize: number }
/** One recovery key without the key itself. */
export interface BitlockerRow {
  id: string;
  assetId: string;
  assetNumber: string;
  description: string | null;
  hostname: string | null;
  picName: string | null;
  drive: string;
  keyId: string | null;
  lastSeenAt: Date;
  /** False when a newer report showed a different key for the same drive. */
  isCurrent: boolean;
  lastViewedAt: Date | null;
  lastViewedBy: string | null;
}
export interface BitlockerViewRow {
  id: string;
  assetNumber: string;
  hostname: string | null;
  drive: string;
  keyId: string | null;
  viewedBy: string | null;
  viewedAt: Date;
}
export interface BitlockerRepository {
  save(assetId: string, keys: RecoveryKey[], by: string): Promise<void>;
  /** Which of these keys are stored, on any asset this person may see. */
  known(recoveryKeys: string[]): Promise<string[]>;
  list(f: BitlockerFilter): Promise<{ items: BitlockerRow[]; total: number }>;
  /** Returns the key and records that `by` opened it. */
  reveal(id: string, by: string): Promise<string | null>;
  views(f: BitlockerFilter): Promise<{ items: BitlockerViewRow[]; total: number }>;
}

// ---------------------------------------------------------------- MAC addresses

export interface NetworkFilter { unitId?: string; q?: string; page: number; pageSize: number }
export interface NetworkRow {
  id: string;
  /** Null for a device that isn't an asset (yet). */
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
  lastSeenAt: Date | null;
}
export interface NetworkHost { id: string; assetNumber: string; hostname: string | null; unitId: string }
export interface NetworkEntry {
  assetId: string | null;
  unitId: string | null;
  hostname: string | null;
  mac: string;
  adapter: string | null;
  lastIp: string | null;
  note: string | null;
}
export interface NetworkRepository {
  /** Cards of one PM tool report. Also links rows typed in earlier for this hostname or MAC. */
  saveReport(asset: { id: string; unitId: string }, hostname: string | null, cards: NetworkCard[], by: string): Promise<void>;
  list(f: NetworkFilter): Promise<{ items: NetworkRow[]; total: number }>;
  get(id: string): Promise<NetworkRow | null>;
  /** First row (in the units this session sees) that has the address. */
  findMac(mac: string, exceptId?: string): Promise<NetworkRow | null>;
  hosts(unitId?: string): Promise<NetworkHost[]>;
  /** Assets of a unit whose hostname or asset number is exactly `q`, ignoring case. */
  matchHost(q: string, unitId: string): Promise<NetworkHost[]>;
  create(e: NetworkEntry, by: string): Promise<string>;
  update(id: string, patch: Partial<NetworkEntry>, by: string): Promise<void>;
  remove(id: string): Promise<void>;
}

// ---------------------------------------------------------------- employees

/** Someone who holds assets or email accounts. Not a login: most have no Jejak account. */
export interface EmployeeRef { id: string; unitId: string; fullName: string; employeeNo: string | null; department: string | null; isActive: boolean }
/** What a form needs to tell people apart; `holding` = asset numbers, empty for someone who may not see assets. */
export interface EmployeeOption extends EmployeeRef { unitCode: string; holding: string[] }
export interface EmployeeRow extends EmployeeRef {
  unitCode: string;
  jobTitle: string | null;
  note: string | null;
  assetCount: number;
  emailCount: number;
}
export interface EmployeeHoldings {
  assets: { id: string; assetNumber: string; model: string | null; hostname: string | null; status: AssetStatus }[];
  emails: { id: string; address: string; kind: EmailKind; isActive: boolean }[];
  /** Direct, and through their assets and emails; `via` is the asset number or address. */
  licenses: { id: string; name: string; via: string | null }[];
}
export type EmployeeStatus = "active" | "inactive" | "holding";
export interface EmployeeFilter {
  unitId?: string;
  q?: string;
  /** "holding" = inactive, but still holding an asset or an active email. */
  status?: EmployeeStatus;
  department?: string;
  page: number;
  pageSize: number;
}
export interface EmployeeEntry { unitId: string; fullName: string; employeeNo: string | null; department: string | null; jobTitle: string | null; isActive: boolean; note: string | null }
export interface EmployeeRepository {
  list(f: EmployeeFilter): Promise<{ items: EmployeeRow[]; total: number }>;
  get(id: string): Promise<EmployeeRow | null>;
  holdings(id: string): Promise<EmployeeHoldings>;
  /** Active employees to suggest in forms. */
  options(withAssets: boolean): Promise<EmployeeOption[]>;
  /** Same name in the unit, ignoring case and extra spaces; active and inactive. */
  byName(name: string, unitId: string): Promise<EmployeeRef[]>;
  byUser(userId: string): Promise<EmployeeRef | null>;
  linkUser(id: string, userId: string): Promise<void>;
  /** Departments in use, on employees and on Jejak accounts. */
  departments(unitId?: string): Promise<string[]>;
  jobTitles(): Promise<string[]>;
  create(e: EmployeeEntry): Promise<string>;
  update(id: string, e: EmployeeEntry): Promise<void>;
  /** Moves assets, emails and licences of `id` to `intoId`, then deletes `id`. */
  merge(id: string, intoId: string): Promise<void>;
  remove(id: string): Promise<void>;
}

// ---------------------------------------------------------------- office email accounts

export interface EmailFilter { unitId?: string; q?: string; active?: boolean; kind?: EmailKind; department?: string; page: number; pageSize: number }
export interface EmailRow {
  id: string;
  unitId: string;
  unitCode: string;
  address: string;
  kind: EmailKind;
  /** The owner, or for a shared mailbox the person in charge (optional). */
  employeeId: string | null;
  employeeName: string | null;
  department: string | null;
  employeeActive: boolean | null;
  isActive: boolean;
  note: string | null;
  /** Names of the licences on this account. */
  licenses: string[];
}
export interface EmailEntry { unitId: string; address: string; kind: EmailKind; employeeId: string | null; isActive: boolean; note: string | null }
export interface EmailRepository {
  list(f: EmailFilter): Promise<{ items: EmailRow[]; total: number }>;
  get(id: string): Promise<EmailRow | null>;
  create(e: EmailEntry, by: string): Promise<string>;
  update(id: string, e: EmailEntry, by: string): Promise<void>;
  remove(id: string): Promise<void>;
}

// ---------------------------------------------------------------- licences

export type LicenseState = "expired" | "expiring" | "over" | "available" | "release";
export interface LicenseFilter { unitId?: string; q?: string; category?: LicenseCategory; state?: LicenseState; page: number; pageSize: number }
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
  /** Seats on someone or something no longer active: inactive employee or email, lost or disposed asset. */
  toRelease: number;
  startDate: string | null;
  expiresAt: string | null;
  /** Days until expiresAt (Jakarta); negative = expired. */
  daysLeft: number | null;
  contractNo: string | null;
  note: string | null;
}
export interface LicenseEntry {
  unitId: string;
  name: string;
  vendor: string | null;
  category: LicenseCategory;
  target: LicenseTarget;
  seats: number;
  startDate: string | null;
  expiresAt: string | null;
  contractNo: string | null;
  note: string | null;
}
export interface LicenseAssignmentRow {
  id: string;
  assetId: string | null;
  assetNumber: string | null;
  hostname: string | null;
  emailId: string | null;
  address: string | null;
  /** Who uses it: the employee, or the holder of the asset or email. */
  employeeId: string | null;
  employeeName: string | null;
  department: string | null;
  toRelease: boolean;
  createdAt: Date;
}
export type LicenseTargetRef = { assetId: string } | { employeeId: string } | { emailId: string };
export interface LicenseRepository {
  list(f: LicenseFilter): Promise<{ items: LicenseRow[]; total: number }>;
  /** Vendors in use, to suggest in the form. */
  vendors(): Promise<string[]>;
  get(id: string): Promise<LicenseRow | null>;
  assignments(id: string): Promise<LicenseAssignmentRow[]>;
  /** Active assets or emails of the licence's unit that don't have it yet. */
  candidates(l: LicenseRow): Promise<{ id: string; label: string; holder: string | null }[]>;
  forAsset(assetId: string): Promise<{ id: string; name: string; expiresAt: string | null; daysLeft: number | null }[]>;
  create(e: LicenseEntry, by: string): Promise<string>;
  update(id: string, e: LicenseEntry, by: string): Promise<void>;
  remove(id: string): Promise<void>;
  assign(id: string, target: LicenseTargetRef, by: string): Promise<void>;
  release(id: string, assignmentId: string): Promise<void>;
}

// ---------------------------------------------------------------- laptop brands & types

export interface LaptopModelRow {
  id: string;
  brand: string;
  name: string;
  note: string | null;
  /** Laptops still owned: everything except lost and disposed. */
  total: number;
  inUse: number;
  available: number;
  repair: number;
  /** Lost or disposed; not part of `total`. */
  gone: number;
}
export interface LaptopModelInput { brand: string; name: string; note: string | null }
export interface LaptopModelRepository {
  list(f: { unitId?: string; q?: string }): Promise<LaptopModelRow[]>;
  get(id: string): Promise<LaptopModelRow | null>;
  /** The model a brand + type already stands for, also under an older or merged name. */
  findByName(brand: string, name: string): Promise<{ id: string; brand: string; name: string } | null>;
  create(m: LaptopModelInput): Promise<string>;
  update(id: string, m: LaptopModelInput): Promise<void>;
  /** Moves the assets and known spellings of `id` to `intoId`, then deletes `id`. */
  merge(id: string, intoId: string): Promise<void>;
  remove(id: string): Promise<void>;
}

export interface Repos {
  network: NetworkRepository;
  employees: EmployeeRepository;
  emails: EmailRepository;
  licenses: LicenseRepository;
  laptopModels: LaptopModelRepository;
  bitlocker: BitlockerRepository;
  reports: ReportRepository;
  audits: AuditRepository;
  kb: KbRepository;
  units: UnitRepository;
  roles: RoleRepository;
  users: UserRepository;
  assets: AssetRepository;
  events: EventRepository;
  documents: DocumentRepository;
  history: AssetHistoryRepository;
  dashboard: DashboardRepository;
  imports: AssetImportRepository;
  pm: PmRepository;
}

/** Runs work in one transaction where RLS sees the session's unit(s). */
export type UnitOfWork = <T>(session: Session, work: (r: Repos) => Promise<T>) => Promise<T>;

export interface FileStorage {
  put(key: string, body: Blob | Uint8Array, contentType: string): Promise<void>;
  signedUrl(key: string, fileName: string): Promise<string>;
  get(key: string): Promise<Uint8Array>;
}
