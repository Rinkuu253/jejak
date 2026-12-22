import { DomainError } from "../domain/asset";
import { splitRecoveryKeys } from "../domain/bitlocker";
import { networkCards } from "../domain/network";
import { nextDueDate, parseDeviceReport, type PmResult } from "../domain/maintenance";
import { AGREED_VIA, FOLLOW_UPS, PM_CONDITIONS, REVISION_REQUESTERS } from "../domain/values";
import { generatePmReportPdf, type PmReportPdfData } from "../infrastructure/pdf";
import { ForbiddenError, NotFoundError } from "./errors";
import type { FileStorage, FindingInput, Repos, ScheduleDetail, ScheduleTab, Session, UnitOfWork, Upload } from "./ports";
import { ALLOWED_UPLOAD, storageKey } from "./record-event";
import { scopeUnit } from "./scope";

interface Deps { uow: UnitOfWork }
interface FileDeps extends Deps { storage: FileStorage; maxUploadBytes: number; appEnv: string }

const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(new Date(v).getTime());
const RESULTS: PmResult[] = ["ok", "ng", "na", "check"];

async function loadSchedule(r: Repos, s: Session, id: string): Promise<ScheduleDetail> {
  const d = await r.pm.schedule(id, s.userId);
  if (!d || (s.unitId && d.unitId !== s.unitId)) throw new NotFoundError("Jadwal maintenance tidak ditemukan");
  return d;
}
const mustBeWorking = (d: ScheduleDetail) => {
  if (d.status === "done") throw new DomainError("Maintenance ini sudah selesai");
  if (d.status !== "in_progress") throw new DomainError("Mulai pengerjaan PM dulu");
};

// ---------------------------------------------------------------- campaigns & schedule list

export interface CampaignRequest {
  unitId?: string;
  name?: string;
  startDate?: string;
  endDate?: string;
  windowDays?: number;
  maxRevisions?: number;
  intervalMonths?: number;
  perDay?: number;
  holidays?: string[];
}

export async function createCampaign(d: Deps, s: Session, i: CampaignRequest) {
  const name = text(i.name);
  if (!name) throw new DomainError("Nama kampanye wajib diisi");
  if (!i.startDate || !i.endDate || !isDate(i.startDate) || !isDate(i.endDate)) throw new DomainError("Tanggal mulai dan selesai wajib diisi");
  if (i.endDate < i.startDate) throw new DomainError("Tanggal selesai harus setelah tanggal mulai");
  const holidays = [...new Set((i.holidays ?? []).map((h) => h.trim()).filter(Boolean))];
  const bad = holidays.find((h) => !isDate(h));
  if (bad) throw new DomainError(`Tanggal libur "${bad}" tidak valid (pakai format YYYY-MM-DD)`);
  const int = (v: number | undefined, def: number, min: number, max: number, label: string) => {
    const n = v ?? def;
    if (!Number.isInteger(n) || n < min || n > max) throw new DomainError(`${label} harus angka ${min}–${max}`);
    return n;
  };
  const input = {
    unitId: scopeUnit(s, i.unitId) ?? s.homeUnitId,
    name,
    startDate: i.startDate,
    endDate: i.endDate,
    windowDays: int(i.windowDays, 7, 0, 60, "Batas waktu"),
    maxRevisions: int(i.maxRevisions, 2, 0, 10, "Batas ganti jadwal"),
    intervalMonths: int(i.intervalMonths, 12, 1, 36, "Interval"),
    holidays,
  };
  const perDay = int(i.perDay, 10, 1, 200, "Aset per hari");
  return d.uow(s, async (r) => {
    if (!(await r.pm.hasTemplate())) throw new DomainError("Belum ada template checklist aktif");
    const id = await r.pm.createCampaign(input, s.userId);
    const generated = await r.pm.generate(id, perDay);
    return { id, generated };
  });
}

export function schedulesView(d: Deps, s: Session, q: { unitId?: string; campaignId?: string; tab: ScheduleTab; q?: string; page: number; pageSize: number }) {
  return d.uow(s, async (r) => {
    await r.pm.markOverdue();
    const campaigns = await r.pm.campaigns(scopeUnit(s, q.unitId));
    const campaign = campaigns.find((c) => c.id === q.campaignId) ?? campaigns[0] ?? null;
    if (!campaign) return { campaigns, campaign: null, summary: null, items: [], total: 0 };
    const [summary, list] = await Promise.all([
      r.pm.summary(campaign.id),
      r.pm.schedules({ campaignId: campaign.id, tab: q.tab, q: q.q, page: q.page, pageSize: q.pageSize }),
    ]);
    return { campaigns, campaign, summary, ...list };
  });
}

export function getSchedule(d: Deps, s: Session, id: string) {
  return d.uow(s, async (r) => {
    await r.pm.markOverdue();
    const detail = await loadSchedule(r, s, id);
    const technicians = await r.users.people(detail.unitId);
    const photos = detail.photos.map(({ storageKey: _k, mimeType: _m, ...p }) => p);
    return { schedule: { ...detail, photos }, technicians };
  });
}

// ---------------------------------------------------------------- planning

export interface PlanRequest {
  date?: string;
  time?: string;
  agreedWith?: string;
  agreedVia?: string;
  requestedBy?: string;
  reason?: string;
  technicianId?: string;
}

export function planSchedule(d: Deps, s: Session, id: string, i: PlanRequest) {
  return d.uow(s, async (r) => {
    const sch = await loadSchedule(r, s, id);
    if (sch.status === "done" || sch.status === "cancelled") throw new DomainError("Jadwal ini sudah selesai atau dibatalkan");
    if (sch.status === "in_progress") throw new DomainError("PM sedang dikerjakan; jadwal tidak bisa diganti");
    if (!i.date || !isDate(i.date) || !/^\d{2}:\d{2}$/.test(i.time ?? "")) throw new DomainError("Isi tanggal dan jam");
    const via = text(i.agreedVia);
    if (via && !AGREED_VIA.includes(via as (typeof AGREED_VIA)[number])) throw new DomainError("Pilihan \"Lewat\" tidak dikenal");
    const newAt = new Date(`${i.date}T${i.time}:00+07:00`);

    const agreedWith = text(i.agreedWith);
    let moved = false;
    if (!sch.plannedAt || sch.plannedAt.getTime() !== newAt.getTime()) {
      // The first agreed date isn't a "change", so it is logged as IT's and not counted toward the limit.
      const requestedBy = sch.plannedAt ? i.requestedBy ?? "user" : "it";
      if (!REVISION_REQUESTERS.includes(requestedBy as (typeof REVISION_REQUESTERS)[number])) throw new DomainError("Pilih siapa yang minta ganti jadwal");
      if (sch.status === "overdue" && !text(i.reason)) throw new DomainError("Jadwal ini sudah lewat batas waktu; alasannya wajib diisi");
      const reason = text(i.reason) ?? (sch.plannedAt ? null : "Jadwal disepakati");
      const counted = requestedBy === "user" || requestedBy === "no_show";
      if (sch.plannedAt && !reason) {
        if (requestedBy === "it" || requestedBy === "escalation") throw new DomainError("Tulis alasan ganti jadwal dari tim IT / eskalasi");
        if (counted && sch.revisionCount + 1 >= sch.maxRevisions) throw new DomainError("Ini ganti jadwal terakhir yang diizinkan; alasannya wajib diisi");
      }
      // Escalation: the final date is set by IT with the approver (e.g. the manager) on record.
      if (requestedBy === "escalation" && !agreedWith) throw new DomainError("Eskalasi: isi \"Disepakati dengan\" dengan nama yang menyetujui (mis. manager)");
      // Rules (limit, window, overdue, escalation lock) are enforced in pm_reschedule().
      await r.pm.reschedule(id, newAt, requestedBy, reason, s.userId);
      moved = true;
    }

    let technicianId = sch.technicianId;
    if (i.technicianId !== undefined) {
      technicianId = text(i.technicianId);
      if (technicianId && !(await r.users.person(technicianId))) throw new DomainError("Teknisi tidak ditemukan");
    }
    await r.pm.update(id, {
      agreedWith,
      agreedVia: via,
      agreedAt: agreedWith ? (agreedWith === sch.agreedWith && !moved ? sch.agreedAt ?? new Date() : new Date()) : null,
      technicianId,
      status: agreedWith ? "agreed" : sch.status === "overdue" && !moved ? "overdue" : "planned",
    });
  });
}

// ---------------------------------------------------------------- doing the work

export function startSchedule(d: Deps, s: Session, id: string) {
  return d.uow(s, async (r) => {
    const sch = await loadSchedule(r, s, id);
    if (sch.status === "in_progress") return;
    if (sch.status === "done" || sch.status === "cancelled") throw new DomainError("Jadwal ini sudah selesai atau dibatalkan");
    await r.pm.update(id, { status: "in_progress", startedAt: new Date(), technicianId: sch.technicianId ?? s.userId });
  });
}

export function setResult(d: Deps, s: Session, id: string, itemId: string, i: { result?: string; note?: string; value?: string }) {
  return d.uow(s, async (r) => {
    const sch = await loadSchedule(r, s, id);
    mustBeWorking(sch);
    const item = sch.items.find((x) => x.id === itemId);
    if (!item) throw new NotFoundError("Item checklist tidak ditemukan");
    if (!RESULTS.includes(i.result as PmResult)) throw new DomainError("Hasil tidak dikenal");
    await r.pm.setResult(sch, itemId, {
      result: i.result!,
      source: "manual",
      value: text(i.value) ?? item.result?.value ?? null,
      note: text(i.note),
      guideVersionId: item.guide?.versionId ?? null,
    }, s.userId);
  });
}

/** New values win. BitLocker fields are numbered per drive, so a report that has any replaces all of the old ones. */
function mergeDeviceInfo(old: Record<string, unknown>, device: Record<string, string>) {
  const isBitlocker = (k: string) => k.startsWith("bitlocker");
  const kept = Object.keys(device).some(isBitlocker) ? Object.fromEntries(Object.entries(old).filter(([k]) => !isBitlocker(k))) : old;
  return { ...kept, ...device, checked_at: new Date().toISOString() };
}

/** PM Toolkit report.json: stored as a device report, mapped to checklist items by auto_key, device info refreshed. */
export function uploadReport(d: Deps, s: Session, id: string, raw: unknown) {
  const { clean, keys } = splitRecoveryKeys(raw);
  const report = parseDeviceReport(clean);
  return d.uow(s, async (r) => {
    const sch = await loadSchedule(r, s, id);
    mustBeWorking(sch);
    const asset = await r.assets.findByNumber(sch.assetNumber);
    if (!asset) throw new NotFoundError("Aset tidak ditemukan");
    if (report.assetNumber && report.assetNumber !== asset.assetNumber) {
      throw new DomainError(`File hasil alat ini untuk ${report.assetNumber}, bukan ${asset.assetNumber}`);
    }
    const matchedBy = report.assetNumber
      ? "asset_number"
      : report.biosSerial && report.biosSerial === asset.biosSerial
        ? "bios_serial"
        : report.hostname && asset.hostname && report.hostname.toLowerCase() === asset.hostname.toLowerCase()
          ? "hostname"
          : "manual";
    await r.pm.saveDeviceReport({ id: sch.id, unitId: sch.unitId, assetId: asset.id }, { ...report, matchedBy, payload: clean }, s.userId);
    await r.bitlocker.save(asset.id, keys, s.userId);
    await r.network.saveReport(asset, report.hostname ?? asset.hostname, networkCards(report.device), s.userId);

    let mapped = 0;
    for (const it of report.items) {
      const item = sch.items.find((x) => x.autoKey === it.key);
      // A technician's manual verdict wins over the toolkit.
      if (!item || item.result?.source === "manual") continue;
      await r.pm.setResult(sch, item.id, { result: it.result, source: "auto", value: it.value, note: null, guideVersionId: item.guide?.versionId ?? null }, s.userId);
      mapped++;
    }
    if (Object.keys(report.device).length || report.biosSerial || report.hostname) {
      await r.pm.updateAssetDevice(
        asset.id,
        { deviceInfo: mergeDeviceInfo(asset.deviceInfo, report.device), biosSerial: report.biosSerial, hostname: report.hostname },
        s.userId,
      );
    }
    return { mapped, total: report.items.length, matchedBy };
  });
}

/**
 * PM tool report for an asset without a PM in progress (bulk upload): stored as a device report with no schedule and
 * the asset's device info refreshed. Checklist results are not touched.
 */
export function uploadAssetReport(d: Deps, s: Session, assetNumber: string, raw: unknown) {
  const { clean, keys } = splitRecoveryKeys(raw);
  const report = parseDeviceReport(clean);
  return d.uow(s, async (r) => {
    const asset = await r.assets.findByNumber(assetNumber);
    if (!asset || (s.unitId && s.unitId !== asset.unitId)) throw new NotFoundError("Aset tidak ditemukan");
    if (report.assetNumber && report.assetNumber !== asset.assetNumber) {
      throw new DomainError(`File hasil alat ini untuk ${report.assetNumber}, bukan ${asset.assetNumber}`);
    }
    const matchedBy = report.assetNumber
      ? "asset_number"
      : report.biosSerial && (report.biosSerial === asset.biosSerial || report.biosSerial === asset.serialNumber)
        ? "bios_serial"
        : report.hostname && asset.hostname && report.hostname.toLowerCase() === asset.hostname.toLowerCase()
          ? "hostname"
          : "manual";
    await r.pm.saveDeviceReport({ id: null, unitId: asset.unitId, assetId: asset.id }, { ...report, matchedBy, payload: clean }, s.userId);
    await r.bitlocker.save(asset.id, keys, s.userId);
    await r.network.saveReport(asset, report.hostname ?? asset.hostname, networkCards(report.device), s.userId);
    await r.pm.updateAssetDevice(
      asset.id,
      { deviceInfo: mergeDeviceInfo(asset.deviceInfo, report.device), biosSerial: report.biosSerial, hostname: report.hostname },
      s.userId,
    );
    return { matchedBy, fields: Object.keys(report.device).length };
  });
}

function findingInput(i: Partial<Record<keyof FindingInput, string>>): Partial<FindingInput> {
  const out: Partial<FindingInput> = {};
  if (i.followUp !== undefined) {
    const f = text(i.followUp);
    if (f && !FOLLOW_UPS.includes(f as (typeof FOLLOW_UPS)[number])) throw new DomainError("Tindak lanjut tidak dikenal");
    out.followUp = f;
  }
  for (const k of ["description", "actionTaken", "partReplaced", "ticketNo", "itemId"] as const) if (i[k] !== undefined) (out as Record<string, string | null>)[k] = text(i[k]);
  return out;
}

export function addFinding(d: Deps, s: Session, id: string, i: Partial<Record<keyof FindingInput, string>>) {
  return d.uow(s, async (r) => {
    const sch = await loadSchedule(r, s, id);
    mustBeWorking(sch);
    const f = findingInput(i);
    if (!f.description) throw new DomainError("Tulis temuannya dulu");
    if (f.itemId && !sch.items.some((x) => x.id === f.itemId)) throw new DomainError("Item checklist tidak ditemukan");
    return r.pm.addFinding(sch, { itemId: f.itemId ?? null, description: f.description, actionTaken: f.actionTaken ?? null, partReplaced: f.partReplaced ?? null, ticketNo: f.ticketNo ?? null, followUp: f.followUp ?? null }, s.userId);
  });
}

export function updateFinding(d: Deps, s: Session, id: string, findingId: string, i: Partial<Record<keyof FindingInput, string>>) {
  return d.uow(s, async (r) => {
    const sch = await loadSchedule(r, s, id);
    mustBeWorking(sch);
    if (!(await r.pm.updateFinding(id, findingId, findingInput(i)))) throw new NotFoundError("Temuan tidak ditemukan");
  });
}

export function deleteFinding(d: Deps, s: Session, id: string, findingId: string) {
  return d.uow(s, async (r) => {
    mustBeWorking(await loadSchedule(r, s, id));
    if (!(await r.pm.deleteFinding(id, findingId))) throw new NotFoundError("Temuan tidak ditemukan");
  });
}

export async function addPhotos(d: FileDeps, s: Session, id: string, stage: "before" | "after", files: File[]) {
  if (!files.length) throw new DomainError("Pilih foto dulu");
  for (const f of files) {
    if (f.size > d.maxUploadBytes) throw new DomainError(`${f.name} melebihi batas ukuran file`);
    if (!ALLOWED_UPLOAD.test(f.type) || f.type === "application/pdf") throw new DomainError(`${f.name}: hanya foto (JPG, PNG)`);
  }
  return d.uow(s, async (r) => {
    const sch = await loadSchedule(r, s, id);
    mustBeWorking(sch);
    const kind = stage === "before" ? "pm_photo_before" : "pm_photo_after";
    const uploads: Upload[] = [];
    for (const f of files) {
      const key = storageKey(d.appEnv, sch.unitCode, sch.assetNumber, kind, new Date(), f);
      await d.storage.put(key, f, f.type);
      uploads.push({ storageKey: key, fileName: f.name, mimeType: f.type, sizeBytes: f.size });
    }
    await r.pm.addPhotos({ id: sch.id, unitId: sch.unitId, assetId: sch.assetId }, kind, uploads, s.userId);
  });
}

export function confirmByUser(d: Deps, s: Session, id: string, name?: string) {
  return d.uow(s, async (r) => {
    mustBeWorking(await loadSchedule(r, s, id));
    const n = text(name);
    await r.pm.update(id, { signedByName: n, signedAt: n ? new Date() : null });
  });
}

export function finishSchedule(d: Deps, s: Session, id: string, overallCondition?: string) {
  return d.uow(s, async (r) => {
    const sch = await loadSchedule(r, s, id);
    mustBeWorking(sch);
    if (!PM_CONDITIONS.includes(overallCondition as (typeof PM_CONDITIONS)[number])) throw new DomainError("Pilih kondisi akhir perangkat");
    const unchecked = sch.items.filter((i) => !i.result || i.result.result === "check");
    if (unchecked.length) throw new DomainError(`${unchecked.length} item belum dicek: ${unchecked.slice(0, 3).map((i) => i.label).join(", ")}${unchecked.length > 3 ? ", …" : ""}`);

    const finished = new Date();
    // Next PM follows the plan (due date + interval), so the yearly campaign doesn't drift with each late finish.
    const next = nextDueDate(String(sch.dueDate), sch.intervalMonths);
    await r.pm.update(id, { status: "done", finishedAt: finished, overallCondition: overallCondition!, nextDueDate: next });

    const ok = sch.items.filter((i) => i.result?.result === "ok").length;
    const ng = sch.items.filter((i) => i.result?.result === "ng").length;
    const note = [`${sch.campaignName} selesai`, `${ok} item baik`, ng ? `${ng} bermasalah` : null, sch.findings.length ? `${sch.findings.length} temuan` : null]
      .filter(Boolean)
      .join(" · ");
    const eventId = await r.pm.recordMaintenanceEvent({ assetId: sch.assetId, unitId: sch.unitId }, note, s.userId);
    const rule = (await r.documents.rules()).find((x) => x.eventType === "maintenance" && x.required) ?? null;
    const reportNumber = rule ? await r.pm.createReport(sch, eventId, rule, s.userId) : null;
    return { nextDueDate: next, reportNumber };
  });
}

export function guideFeedback(d: Deps, s: Session, id: string, i: { articleId?: string; versionId?: string; helpful?: boolean }) {
  return d.uow(s, async (r) => {
    const sch = await loadSchedule(r, s, id);
    const item = sch.items.find((x) => x.guide?.articleId === i.articleId && x.guide?.versionId === i.versionId);
    if (!item || typeof i.helpful !== "boolean") throw new DomainError("Panduan tidak ditemukan");
    await r.pm.feedback(sch, i.articleId!, i.versionId!, i.helpful, s.userId);
  });
}

const iso = (v: Date | string | null | undefined) => (v ? new Date(v).toISOString() : null);
const PHOTO_LIMIT = 6;

/** Everything the PM report PDF prints, including photo bytes read from storage. */
export async function pmReportData(
  storage: FileStorage,
  sch: ScheduleDetail,
  doc: { docNumber: string; docDate: string } | null,
): Promise<PmReportPdfData> {
  const counted = sch.revisions.find((r) => r.counted) ?? sch.revisions[0];
  const photos = await Promise.all(
    sch.photos.slice(0, PHOTO_LIMIT).map(async (p) => ({
      stage: p.kind === "pm_photo_after" ? ("after" as const) : ("before" as const),
      takenAt: new Date(p.createdAt).toISOString(),
      mimeType: p.mimeType ?? "",
      bytes: p.storageKey ? await storage.get(p.storageKey).catch(() => null) : null,
    })),
  );
  return {
    document: doc ? { docNumber: doc.docNumber, docDate: doc.docDate } : null,
    unit: { name: sch.unitName || sch.unitCode, code: sch.unitCode },
    campaignName: sch.campaignName,
    asset: {
      assetNumber: sch.assetNumber,
      description: sch.description,
      model: sch.model,
      serialNumber: sch.serialNumber,
      hostname: sch.hostname,
      biosSerial: sch.biosSerial,
      location: sch.location,
      picName: sch.picName,
      picDepartment: sch.picDepartment,
    },
    schedule: {
      plannedAt: iso(sch.plannedAt),
      agreedWith: sch.agreedWith,
      agreedVia: sch.agreedVia,
      revisionCount: sch.revisionCount,
      maxRevisions: sch.maxRevisions,
      lastRevision: counted ? { requestedBy: counted.requestedBy, reason: counted.reason } : null,
      startedAt: iso(sch.startedAt),
      finishedAt: iso(sch.finishedAt),
      overallCondition: sch.overallCondition,
      technicianName: sch.technicianName,
      signedByName: sch.signedByName,
      signedAt: iso(sch.signedAt),
      nextDueDate: sch.nextDueDate,
    },
    reportReceivedAt: iso(sch.report?.receivedAt),
    items: sch.items.map((i) => ({
      id: i.id,
      group: i.itemGroup,
      label: i.label,
      checkType: i.checkType,
      result: i.result?.result ?? null,
      source: i.result?.source ?? null,
      value: i.result?.value ?? null,
      note: i.result?.note ?? null,
    })),
    findings: sch.findings.map((f) => ({
      itemId: f.itemId,
      description: f.description,
      actionTaken: f.actionTaken,
      partReplaced: f.partReplaced,
      followUp: f.followUp,
    })),
    photos,
  };
}

export function getSchedulePdf(d: FileDeps, s: Session, id: string) {
  return d.uow(s, async (r) => {
    const sch = await loadSchedule(r, s, id);
    const doc = await r.documents.findByPmScheduleId(id);

    const pdfData = await pmReportData(d.storage, sch, doc);
    const buffer = await generatePmReportPdf(pdfData);
    const safeDocNumber = (doc?.docNumber || `PM-${sch.unitCode}-${sch.assetNumber}`).replace(/[\/\\]/g, "_");
    const fileName = `${safeDocNumber}.pdf`;

    if (doc) {
      const year = doc.docDate.slice(0, 4);
      const month = doc.docDate.slice(5, 7);
      const key = `${d.appEnv}/${sch.unitCode}/${sch.assetNumber}/generated/${year}/${month}/${safeDocNumber}.pdf`;
      try {
        await d.storage.put(key, buffer, "application/pdf");
        await r.documents.setGeneratedKey(doc.id, key);
      } catch {
        // Storage failure doesn't block PDF preview
      }
    }

    return { buffer, fileName };
  });
}

// ---------------------------------------------------------------- checklist templates

const mustAllUnits = (s: Session) => {
  if (s.unitId) throw new ForbiddenError("Hanya role dengan akses semua unit yang bisa mengubah template checklist PM");
};

export function listTemplates(d: Deps, s: Session) {
  return d.uow(s, (r) => r.pm.templates());
}

export function listAssetGroups(d: Deps, s: Session) {
  return d.uow(s, (r) => r.pm.assetGroups());
}

export function getTemplate(d: Deps, s: Session, id: string) {
  return d.uow(s, async (r) => {
    const tpl = await r.pm.template(id);
    if (!tpl) throw new NotFoundError("Template checklist tidak ditemukan");
    return tpl;
  });
}

export function createTemplate(
  d: Deps,
  s: Session,
  input: { name?: string; assetGroup?: string | null; copyFromId?: string },
) {
  mustAllUnits(s);
  const name = text(input.name);
  if (!name) throw new DomainError("Nama template wajib diisi");
  const assetGroup = text(input.assetGroup);

  return d.uow(s, async (r) => {
    return r.pm.createTemplate({ name, assetGroup, copyFromId: input.copyFromId });
  });
}

export function updateTemplate(
  d: Deps,
  s: Session,
  id: string,
  patch: { name?: string; assetGroup?: string | null; isActive?: boolean },
) {
  mustAllUnits(s);
  return d.uow(s, async (r) => {
    const tpl = await r.pm.template(id);
    if (!tpl) throw new NotFoundError("Template checklist tidak ditemukan");

    const name = patch.name !== undefined ? text(patch.name) : undefined;
    if (patch.name !== undefined && !name) throw new DomainError("Nama template tidak boleh kosong");
    const assetGroup = patch.assetGroup !== undefined ? text(patch.assetGroup) : undefined;

    await r.pm.updateTemplate(id, {
      name: name ?? undefined,
      assetGroup,
      isActive: patch.isActive,
    });
  });
}

export function deleteTemplate(d: Deps, s: Session, id: string) {
  mustAllUnits(s);
  return d.uow(s, async (r) => {
    const tpl = await r.pm.template(id);
    if (!tpl) throw new NotFoundError("Template checklist tidak ditemukan");

    if (!tpl.assetGroup) {
      const all = await r.pm.templates();
      const defaults = all.filter((x) => !x.assetGroup && x.isActive);
      if (defaults.length <= 1 && defaults.some((d) => d.id === id)) {
        throw new DomainError("Template bawaan (tanpa kelompok aset) utama tidak boleh dihapus");
      }
    }

    return r.pm.deleteTemplate(id);
  });
}

export function addTemplateItem(
  d: Deps,
  s: Session,
  templateId: string,
  item: { itemGroup?: string; label?: string; checkType?: "auto" | "manual"; autoKey?: number | null; sortOrder?: number },
) {
  mustAllUnits(s);
  const label = text(item.label);
  if (!label) throw new DomainError("Label item pemeriksaan wajib diisi");
  const itemGroup = text(item.itemGroup) || "Pemeriksaan Umum";
  const checkType = item.checkType === "auto" ? "auto" : "manual";
  const autoKey = typeof item.autoKey === "number" && !isNaN(item.autoKey) ? item.autoKey : null;

  return d.uow(s, async (r) => {
    const tpl = await r.pm.template(templateId);
    if (!tpl) throw new NotFoundError("Template checklist tidak ditemukan");

    return r.pm.addItem(templateId, {
      itemGroup,
      label,
      checkType,
      autoKey,
      sortOrder: item.sortOrder,
    });
  });
}

export function updateTemplateItem(
  d: Deps,
  s: Session,
  templateId: string,
  itemId: string,
  patch: { itemGroup?: string; label?: string; checkType?: "auto" | "manual"; autoKey?: number | null; sortOrder?: number; isActive?: boolean },
) {
  mustAllUnits(s);
  return d.uow(s, async (r) => {
    const tpl = await r.pm.template(templateId);
    if (!tpl) throw new NotFoundError("Template checklist tidak ditemukan");
    const item = tpl.items.find((i) => i.id === itemId);
    if (!item) throw new NotFoundError("Item pemeriksaan tidak ditemukan");

    const label = patch.label !== undefined ? text(patch.label) : undefined;
    if (patch.label !== undefined && !label) throw new DomainError("Label item tidak boleh kosong");
    const itemGroup = patch.itemGroup !== undefined ? text(patch.itemGroup) || "Pemeriksaan Umum" : undefined;
    const checkType = patch.checkType ? (patch.checkType === "auto" ? "auto" : "manual") : undefined;
    const autoKey = patch.autoKey !== undefined ? (typeof patch.autoKey === "number" && !isNaN(patch.autoKey) ? patch.autoKey : null) : undefined;

    await r.pm.updateItem(itemId, {
      itemGroup,
      label: label ?? undefined,
      checkType,
      autoKey,
      sortOrder: patch.sortOrder,
      isActive: patch.isActive,
    });
  });
}

export function deleteTemplateItem(d: Deps, s: Session, templateId: string, itemId: string) {
  mustAllUnits(s);
  return d.uow(s, async (r) => {
    const tpl = await r.pm.template(templateId);
    if (!tpl) throw new NotFoundError("Template checklist tidak ditemukan");
    if (!tpl.items.some((i) => i.id === itemId)) throw new NotFoundError("Item pemeriksaan tidak ditemukan");
    return r.pm.deleteItem(itemId);
  });
}

export function reorderTemplateItems(d: Deps, s: Session, templateId: string, itemIds: string[]) {
  mustAllUnits(s);
  return d.uow(s, async (r) => {
    const tpl = await r.pm.template(templateId);
    if (!tpl) throw new NotFoundError("Template checklist tidak ditemukan");
    await r.pm.reorderItems(templateId, itemIds);
  });
}
