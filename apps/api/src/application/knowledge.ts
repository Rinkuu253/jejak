import { DomainError } from "../domain/asset";
import { KB_KINDS } from "../domain/values";
import { NotFoundError } from "./errors";
import type { KbFilter, KbMeta, KbPayload, KbStatus, Session, UnitOfWork } from "./ports";

interface Deps { uow: UnitOfWork }

export interface ArticleRequest {
  title?: string;
  kind?: string;
  checklistItemId?: string | null;
  assetGroups?: string[];
  tags?: string[];
  aiUsable?: boolean;
  reviewEveryMonths?: number;
}

export interface VersionRequest {
  summary?: string;
  steps?: string[];
  passCriteria?: string | null;
  failCriteria?: string | null;
  failAction?: string | null;
  defaultFollowUp?: string | null;
  estMinutes?: number | null;
  changeNote?: string;
}

const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const list = (v: unknown, max = 50) =>
  Array.isArray(v) ? [...new Set(v.map((x) => text(x)).filter((x): x is string => !!x))].slice(0, max) : [];
const isUuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

const slugify = (title: string) =>
  title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "panduan";

const KINDS = KB_KINDS as readonly string[];
const FOLLOW_UPS = ["replace_part", "handled", "monitor"];

function metaFrom(input: ArticleRequest): KbMeta {
  const title = text(input.title);
  if (!title) throw new DomainError("Judul panduan wajib diisi");
  const kind = text(input.kind) ?? "checklist_guide";
  if (!KINDS.includes(kind)) throw new DomainError("Jenis panduan tidak dikenal");
  const checklistItemId = text(input.checklistItemId);
  if (checklistItemId && !isUuid(checklistItemId)) throw new DomainError("Item checklist tidak valid");
  const months = Number(input.reviewEveryMonths ?? 12);
  if (!Number.isInteger(months) || months < 1 || months > 60) throw new DomainError("Jadwal tinjau harus 1–60 bulan");
  return {
    title,
    kind,
    checklistItemId: checklistItemId || null,
    assetGroups: list(input.assetGroups),
    tags: list(input.tags, 20).map((t) => t.toLowerCase()),
    aiUsable: input.aiUsable !== false,
    reviewEveryMonths: months,
  };
}

function payloadFrom(input: VersionRequest): { payload: KbPayload; changeNote: string } {
  const summary = text(input.summary);
  if (!summary) throw new DomainError("Ringkasan panduan wajib diisi");
  const steps = list(input.steps, 30);
  if (!steps.length) throw new DomainError("Tulis minimal satu langkah");
  const changeNote = text(input.changeNote);
  if (!changeNote) throw new DomainError("Catatan perubahan wajib diisi");
  const followUp = text(input.defaultFollowUp);
  if (followUp && !FOLLOW_UPS.includes(followUp)) throw new DomainError("Tindak lanjut bawaan tidak dikenal");
  const est = input.estMinutes == null || input.estMinutes === ("" as unknown) ? null : Number(input.estMinutes);
  if (est !== null && (!Number.isInteger(est) || est < 1 || est > 600)) throw new DomainError("Perkiraan waktu harus 1–600 menit");
  return {
    changeNote,
    payload: {
      summary,
      steps,
      passCriteria: text(input.passCriteria),
      failCriteria: text(input.failCriteria),
      failAction: text(input.failAction),
      defaultFollowUp: followUp,
      estMinutes: est,
    },
  };
}

/** One published guide per checklist item: the PM screen shows a single guide for each item. */
async function ensureItemFree(r: { kb: { linkedArticle(itemId: string, except?: string): Promise<{ id: string; title: string } | null> } }, meta: KbMeta, exceptId?: string) {
  if (!meta.checklistItemId) return;
  const other = await r.kb.linkedArticle(meta.checklistItemId, exceptId);
  if (other) throw new DomainError(`Item ini sudah punya panduan terbit: "${other.title}". Hapus tautannya di sana dulu.`);
}

export function listArticles(d: Deps, s: Session, f: KbFilter) {
  return d.uow(s, (r) => r.kb.list(f));
}

export function knowledgeStats(d: Deps, s: Session) {
  return d.uow(s, (r) => r.kb.stats());
}

export function checklistOptions(d: Deps, s: Session) {
  return d.uow(s, (r) => r.kb.checklistOptions());
}

export function getArticle(d: Deps, s: Session, id: string) {
  return d.uow(s, async (r) => {
    const article = await r.kb.detail(id);
    if (!article) throw new NotFoundError("Panduan tidak ditemukan");
    return article;
  });
}

/** Creates the guide and publishes its first version in one transaction. */
export function createArticle(d: Deps, s: Session, input: ArticleRequest & VersionRequest) {
  const meta = metaFrom(input);
  const { payload, changeNote } = payloadFrom(input);
  return d.uow(s, async (r) => {
    await ensureItemFree(r, meta);
    const slug = `${slugify(meta.title)}-${crypto.randomUUID().slice(0, 6)}`;
    const id = await r.kb.createArticle(slug, meta);
    await r.kb.publish(id, payload, changeNote, s.userId);
    return { id };
  });
}

export function updateArticleMeta(d: Deps, s: Session, id: string, input: ArticleRequest) {
  const meta = metaFrom(input);
  return d.uow(s, async (r) => {
    const article = await r.kb.detail(id);
    if (!article) throw new NotFoundError("Panduan tidak ditemukan");
    await ensureItemFree(r, meta, id);
    await r.kb.updateMeta(id, meta);
  });
}

/** Each save is a new version; older versions are never changed (append-only in the database). */
export function publishVersion(d: Deps, s: Session, id: string, input: VersionRequest) {
  const { payload, changeNote } = payloadFrom(input);
  return d.uow(s, async (r) => {
    const article = await r.kb.detail(id);
    if (!article) throw new NotFoundError("Panduan tidak ditemukan");
    const versionId = await r.kb.publish(id, payload, changeNote, s.userId);
    return { versionId, status: "published" as KbStatus };
  });
}
