import { DomainError } from "../domain/asset";
import { NotFoundError } from "./errors";
import type { AuditItemFilter, AuditResult, Session, UnitOfWork } from "./ports";
import { scopeUnit } from "./scope";

interface Deps { uow: UnitOfWork }

const MARKS: AuditResult[] = ["found", "wrong_location", "missing"];
const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

/** Audits belong to one unit: the viewer's own unit, or the unit picked in the top bar (all units when none). */
export function listAudits(d: Deps, s: Session, unitId?: string) {
  return d.uow(s, (r) => r.audits.list(scopeUnit(s, unitId)));
}

/** Unit a new audit is taken in: the top-bar unit, else the user's home unit (same rule as PM campaigns). */
const auditUnit = (s: Session, unitId?: string) => scopeUnit(s, unitId) ?? s.homeUnitId;

export function getAudit(d: Deps, s: Session, id: string, filter: AuditItemFilter) {
  return d.uow(s, async (r) => {
    const audit = await r.audits.detail(id, filter);
    if (!audit) throw new NotFoundError("Audit tidak ditemukan");
    return audit;
  });
}

const MAX_PICKED = 5000;

/** Assets that can go into a new audit: the same unit createAudit uses. */
export function auditCandidates(d: Deps, s: Session, unitId?: string) {
  return d.uow(s, (r) => r.audits.candidates(auditUnit(s, unitId)));
}

/** `assetIds` omitted = every asset in the unit; given = only those (a large unit is split over several audits). */
export function createAudit(d: Deps, s: Session, input: { title?: string; location?: string | null; assetIds?: string[]; unitId?: string }) {
  const title = text(input.title);
  if (!title) throw new DomainError("Nama audit wajib diisi");
  const assetIds = input.assetIds ? [...new Set(input.assetIds)] : null;
  if (assetIds && assetIds.length === 0) throw new DomainError("Pilih minimal satu aset untuk diaudit.");
  if (assetIds && assetIds.length > MAX_PICKED) throw new DomainError(`Maksimal ${MAX_PICKED} aset per audit.`);
  return d.uow(s, async (r) => {
    const { id, count } = await r.audits.create(auditUnit(s, input.unitId), { title, location: text(input.location), assetIds }, s.userId);
    // Throwing rolls the empty audit back.
    if (count === 0) throw new DomainError(assetIds ? "Aset yang dipilih tidak ada di unit ini atau sudah dihapuskan." : "Belum ada aset di unit ini.");
    return { id, count };
  });
}

/** Records what the auditor found for one asset. Scanning an asset that isn't in the snapshot adds it to the audit. */
export function markAsset(d: Deps, s: Session, id: string, input: { assetNumber?: string; result?: string; note?: string | null }) {
  const assetNumber = text(input.assetNumber);
  if (!assetNumber) throw new DomainError("Nomor aset wajib diisi");
  const result = (MARKS as string[]).includes(input.result ?? "") ? (input.result as AuditResult) : null;
  if (!result) throw new DomainError("Hasil audit tidak dikenal");
  return d.uow(s, async (r) => {
    const audit = await r.audits.head(id);
    if (!audit) throw new NotFoundError("Audit tidak ditemukan");
    if (audit.finishedAt) throw new DomainError("Audit sudah selesai. Buka lagi kalau mau mengubah hasilnya.");
    const hit = await r.audits.mark(id, assetNumber, result, text(input.note), s.userId);
    if (!hit) throw new NotFoundError(`Aset ${assetNumber} tidak ditemukan di unit audit ini`);
    return hit;
  });
}

export function setAuditFinished(d: Deps, s: Session, id: string, finished: boolean) {
  return d.uow(s, async (r) => {
    const audit = await r.audits.head(id);
    if (!audit) throw new NotFoundError("Audit tidak ditemukan");
    if (finished && audit.finishedAt) throw new DomainError("Audit sudah selesai");
    if (!finished && !audit.finishedAt) throw new DomainError("Audit belum selesai");
    await r.audits.setFinished(id, finished);
  });
}
