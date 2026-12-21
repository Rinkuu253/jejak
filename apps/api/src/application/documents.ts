import { DomainError } from "../domain/asset";
import { generateBeritaAcaraPdf, generatePmReportPdf, type BeritaAcaraPdfData } from "../infrastructure/pdf";
import { pmReportData } from "./maintenance";
import { ForbiddenError, NotFoundError } from "./errors";
import type { DocumentFilter, FileStorage, Session, UnitOfWork, Upload } from "./ports";
import { ALLOWED_UPLOAD, storageKey } from "./record-event";
import { scopeUnit } from "./scope";

interface Deps {
  uow: UnitOfWork;
  storage: FileStorage;
  maxUploadBytes: number;
  appEnv: string;
}

const MAX_ARCHIVE_FILES = 200;

function checkFile(f: File, maxBytes: number): string | null {
  if (f.size > maxBytes) return "File melebihi batas ukuran";
  if (!ALLOWED_UPLOAD.test(f.type)) return "Hanya PDF atau gambar (JPG, PNG)";
  return null;
}

export const listDocuments = (d: { uow: UnitOfWork }, s: Session, f: DocumentFilter) =>
  d.uow(s, (r) => r.documents.list({ ...f, unitId: scopeUnit(s, f.unitId) }));

/** One document in the same shape as the lists (used by the scan upload page). */
export const getDocument = async (d: { uow: UnitOfWork }, s: Session, id: string) => {
  const r = await listDocuments(d, s, { id, page: 1, pageSize: 1 });
  if (r.items.length === 0) throw new NotFoundError("Dokumen tidak ditemukan");
  return r.items[0];
};

export const documentTypes = (d: { uow: UnitOfWork }, s: Session) => d.uow(s, (r) => r.documents.types());
export const documentRules = (d: { uow: UnitOfWork }, s: Session) => d.uow(s, (r) => r.documents.rules());

/** Signed scan for a printed document. A second upload becomes version 2; the old scan is kept. */
export async function uploadScans(deps: Deps, s: Session, documentId: string, files: File[]) {
  if (files.length === 0) throw new DomainError("Pilih file scan atau foto dokumen dulu");
  for (const f of files) {
    const problem = checkFile(f, deps.maxUploadBytes);
    if (problem) throw new DomainError(`${f.name}: ${problem}`);
  }
  return deps.uow(s, async (r) => {
    const doc = await r.documents.target(documentId);
    if (!doc || (s.unitId && doc.unitId !== s.unitId)) throw new NotFoundError("Dokumen tidak ditemukan");
    if (doc.status === "cancelled") throw new DomainError("Dokumen ini sudah dibatalkan");
    const at = new Date(doc.docDate);
    const uploads: Upload[] = [];
    for (const f of files) {
      const key = storageKey(deps.appEnv, doc.unitCode, doc.assetNumber ?? "_tanpa-aset", "signed_scan", at, f);
      await deps.storage.put(key, f, f.type);
      uploads.push({ storageKey: key, fileName: f.name, mimeType: f.type, sizeBytes: f.size });
    }
    const version = await r.documents.addScans(doc, uploads, s.userId);
    return { docNumber: doc.docNumber, version };
  });
}

/** Which events need a signed paper. Global setting, so only all-unit roles may change it. */
export async function setRuleRequired(d: { uow: UnitOfWork }, s: Session, eventType: string, required: boolean) {
  if (s.unitId) throw new ForbiddenError("Hanya role dengan akses semua unit yang bisa mengubah aturan dokumen");
  const ok = await d.uow(s, (r) => r.documents.setRuleRequired(eventType, required));
  if (!ok) throw new NotFoundError("Aturan dokumen tidak ditemukan");
}

export interface ArchiveRow {
  fileName: string;
  assetNumber: string | null;
  typeLabel: string | null;
  docDate: string | null;
  result: "ready" | "saved" | "error";
  message: string | null;
  docNumber: string | null;
}

// NOMORASET_JENIS_TAHUN-BULAN-TANGGAL.ext, e.g. ACM-IT8024-NBK001_BAST_2024-03-20.pdf
const ARCHIVE_NAME = /^(.+)_([A-Za-z]{2,6})_(\d{4}-\d{2}-\d{2})\.[A-Za-z0-9]{2,5}$/;

/** Old paper archive in bulk. dryRun checks every file name without uploading anything. */
export async function uploadArchive(deps: Deps, s: Session, files: File[], dryRun: boolean): Promise<ArchiveRow[]> {
  if (files.length === 0) throw new DomainError("Pilih file arsip dulu");
  if (files.length > MAX_ARCHIVE_FILES) throw new DomainError(`Maksimal ${MAX_ARCHIVE_FILES} file sekaligus`);
  const today = new Date().toISOString().slice(0, 10);

  return deps.uow(s, async (r) => {
    const types = await r.documents.types();
    const out: ArchiveRow[] = [];
    for (const f of files) {
      const row: ArchiveRow = { fileName: f.name, assetNumber: null, typeLabel: null, docDate: null, result: "error", message: null, docNumber: null };
      out.push(row);
      const m = ARCHIVE_NAME.exec(f.name.trim());
      if (!m) {
        row.message = "Nama file tidak sesuai format";
        continue;
      }
      const [, number, code, date] = m;
      row.assetNumber = number;
      row.docDate = date;
      const type = types.find((t) => t.prefix === code.toUpperCase());
      if (!type) {
        row.message = `Kode jenis "${code}" tidak dikenal`;
        continue;
      }
      row.typeLabel = type.label;
      if (Number.isNaN(new Date(date).getTime()) || date > today) {
        row.message = "Tanggal di nama file tidak valid";
        continue;
      }
      const problem = checkFile(f, deps.maxUploadBytes);
      if (problem) {
        row.message = problem;
        continue;
      }
      const asset = await r.assets.findByNumber(number);
      if (!asset || (s.unitId && asset.unitId !== s.unitId)) {
        row.message = "Aset tidak ditemukan";
        continue;
      }
      row.result = "ready";
      if (dryRun) continue;

      const [unit] = await r.units.list(asset.unitId);
      const key = storageKey(deps.appEnv, unit.code, asset.assetNumber, "signed_scan", new Date(date), f);
      await deps.storage.put(key, f, f.type);
      row.docNumber = await r.documents.createLegacy({
        unitId: asset.unitId,
        assetId: asset.id,
        docTypeId: type.id,
        prefix: type.prefix,
        assetNumber: asset.assetNumber,
        docDate: date,
        by: s.userId,
        upload: { storageKey: key, fileName: f.name, mimeType: f.type, sizeBytes: f.size },
      });
      row.result = "saved";
    }
    return out;
  });
}

export async function getDocumentPdf(deps: Deps, s: Session, documentId: string) {
  return deps.uow(s, async (r) => {
    const doc = await r.documents.fullDetail(documentId);
    if (!doc || (s.unitId && doc.unit.id !== s.unitId)) {
      throw new NotFoundError("Dokumen tidak ditemukan");
    }
    if (doc.isLegacy) throw new DomainError("Dokumen arsip lama hanya tersedia sebagai scan aslinya");

    let buffer: Uint8Array;
    const safeDocNumber = doc.docNumber.replace(/[\/\\]/g, "_");
    const fileName = `${safeDocNumber}.pdf`;

    if (doc.pmScheduleId) {
      const sch = await r.pm.schedule(doc.pmScheduleId, s.userId);
      if (!sch) throw new NotFoundError("Data maintenance tidak ditemukan");

      const pmData = await pmReportData(deps.storage, sch, doc);
      buffer = await generatePmReportPdf(pmData);
    } else {
      const baData: BeritaAcaraPdfData = {
        document: {
          id: doc.id,
          docNumber: doc.docNumber,
          docDate: doc.docDate,
          createdAt: doc.createdAt.toISOString(),
          status: doc.status,
          isLegacy: doc.isLegacy,
          typeKey: doc.type.key,
          typeLabel: doc.type.label,
          typePrefix: doc.type.prefix,
        },
        unit: doc.unit,
        creator: doc.creator,
        recipient: doc.recipient,
        event: doc.event
          ? {
              id: doc.event.id,
              eventType: doc.event.eventType,
              occurredAt: doc.event.occurredAt.toISOString(),
              ticketNo: doc.event.ticketNo,
              note: doc.event.note,
              beforeState: doc.event.beforeState,
              afterState: doc.event.afterState,
            }
          : null,
        asset: doc.asset,
      };
      buffer = await generateBeritaAcaraPdf(baData);
    }

    const year = doc.docDate.slice(0, 4);
    const month = doc.docDate.slice(5, 7);
    const assetNum = doc.asset?.assetNumber || "_tanpa-aset";
    const key = `${deps.appEnv}/${doc.unit.code}/${assetNum}/generated/${year}/${month}/${safeDocNumber}.pdf`;

    try {
      await deps.storage.put(key, buffer, "application/pdf");
      await r.documents.setGeneratedKey(doc.id, key);
    } catch {
      // Storage failure doesn't block PDF preview
    }

    return { buffer, fileName, docNumber: doc.docNumber };
  });
}
