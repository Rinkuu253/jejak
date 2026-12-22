import { randomUUID } from "node:crypto";
import { applyEvent, DomainError, eventDetails, type AssetState, type EventInput } from "../domain/asset";
import type { DocMode } from "../domain/documents";
import type { AttachmentKind } from "../domain/values";
import { resolveEmployee } from "./employees";
import { NotFoundError } from "./errors";
import type { AssetRecord, FileStorage, Repos, Session, UnitOfWork, Upload } from "./ports";

interface Deps {
  uow: UnitOfWork;
  storage: FileStorage;
  maxUploadBytes: number;
  appEnv: string;
}

export interface RecordEventRequest extends EventInput {
  assetNumber: string;
  occurredAt: string;
  ticketNo?: string;
  correctsId?: string;
  /** Handover only: moves the asset to this unit. Empty keeps the unit it is in. */
  unitId?: string;
  /** Department for a holder who isn't registered yet. */
  picDepartment?: string;
  docMode?: DocMode;
  replacementNumber?: string;
  documentFiles: File[];
  photos: File[];
  attachments: File[];
}

export const ALLOWED_UPLOAD = /^(application\/pdf|image\/(png|jpe?g|webp|heic|heif))$/i;
const EXT: Record<string, string> = { "application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg", "image/jpg": "jpg", "image/webp": "webp", "image/heic": "heic", "image/heif": "heif" };

const clean = (v?: string) => (v && v.trim() ? v.trim() : null);

/** {env}/{unit}/{asset_number}/{kind}/{yyyy}/{mm}/{uuid}_{variant}.{ext}, per the ERD. */
export function storageKey(appEnv: string, unitCode: string, assetNumber: string, kind: AttachmentKind, at: Date, file: File) {
  const fromName = /\.([a-z0-9]{1,5})$/i.exec(file.name)?.[1]?.toLowerCase();
  const ext = fromName ?? EXT[file.type.toLowerCase()] ?? "bin";
  const mm = String(at.getMonth() + 1).padStart(2, "0");
  return `${appEnv}/${unitCode}/${assetNumber}/${kind}/${at.getFullYear()}/${mm}/${randomUUID()}_orig.${ext}`;
}

const stateOf = (a: AssetRecord): AssetState => ({
  status: a.status,
  employeeId: a.employeeId,
  picName: a.picName,
  location: a.location,
  condition: a.condition,
  accessories: a.accessories,
});

export async function recordEvent(deps: Deps, session: Session, req: RecordEventRequest) {
  const occurredAt = new Date(req.occurredAt);
  if (Number.isNaN(occurredAt.getTime())) throw new DomainError("Tanggal tidak valid");
  for (const f of [...req.documentFiles, ...req.photos, ...req.attachments]) {
    if (f.size > deps.maxUploadBytes) throw new DomainError(`${f.name} melebihi batas ukuran file`);
    if (!ALLOWED_UPLOAD.test(f.type)) throw new DomainError(`${f.name}: hanya PDF atau gambar yang diterima`);
  }

  return deps.uow(session, async (r) => {
    const asset = await r.assets.findByNumber(req.assetNumber.trim());
    if (!asset || (session.unitId && asset.unitId !== session.unitId)) throw new NotFoundError("Aset tidak ditemukan");
    if (asset.status === "disposed" && req.type !== "correction") {
      throw new DomainError("Aset yang sudah dihapuskan hanya bisa dikoreksi");
    }

    const unitId = req.type === "handover" ? clean(req.unitId) : null;
    if (unitId && unitId !== asset.unitId && !(await r.units.list(session.unitId)).some((u) => u.id === unitId)) throw new DomainError("Unit tidak ditemukan atau sudah nonaktif");

    const correctsId = req.type === "correction" ? clean(req.correctsId) : null;
    if (req.type === "correction") {
      if (!correctsId) throw new DomainError("Pilih catatan yang mau dikoreksi");
      if (!(await r.events.belongsTo(correctsId, asset.id))) throw new DomainError("Catatan yang dikoreksi bukan milik aset ini");
    }

    const before = stateOf(asset);
    const takesHolder = req.type === "handover" || req.type === "correction";
    const holder = takesHolder
      ? await resolveEmployee(r, { employeeId: req.employeeId, name: req.picName, department: req.picDepartment }, unitId ?? asset.unitId, asset.employeeId)
      : null;
    const next = applyEvent(before, { ...req, picName: holder?.fullName, employeeId: holder?.id });
    const rule = (await r.documents.rules()).find((x) => x.eventType === req.type && x.required) ?? null;
    const docMode: DocMode = req.docMode ?? "generate";
    if (rule && docMode === "upload" && req.documentFiles.length === 0) {
      throw new DomainError("Upload file dokumen bertanda tangan terlebih dahulu");
    }

    const [unit] = await r.units.list(asset.unitId);
    const upload = async (files: File[], kind: AttachmentKind): Promise<Upload[]> => {
      const out: Upload[] = [];
      for (const f of files) {
        const key = storageKey(deps.appEnv, unit.code, asset.assetNumber, kind, occurredAt, f);
        await deps.storage.put(key, f, f.type);
        out.push({ storageKey: key, fileName: f.name, mimeType: f.type, sizeBytes: f.size });
      }
      return out;
    };
    const signedFiles = rule && docMode === "upload" ? req.documentFiles : [];
    const files = {
      signed: await upload(signedFiles, "signed_scan"),
      photos: await upload(req.photos, "photo"),
      other: await upload([...req.attachments, ...(rule ? [] : req.documentFiles)], "other"),
    };

    const result = await r.events.record({
      asset,
      type: req.type,
      occurredAt,
      before,
      next,
      details: eventDetails(req),
      note: clean(req.note),
      ticketNo: clean(req.ticketNo),
      correctsId,
      unitId,
      userId: session.userId,
      rule,
      docMode,
      files,
    });

    if (req.type === "repair" && clean(req.replacementNumber)) await lendReplacement(r, session, asset, req, occurredAt);
    return { eventId: result.eventId, assetNumber: asset.assetNumber, documentNumber: result.documentNumber };
  });
}

/** A temporary replacement is logged as a handover of the spare to the same PIC. */
async function lendReplacement(r: Repos, session: Session, broken: AssetRecord, req: RecordEventRequest, occurredAt: Date) {
  if (!broken.picName) throw new DomainError("Aset ini tidak punya pemakai, jadi tidak perlu perangkat pengganti");
  const spare = await r.assets.findByNumberOrSerial(clean(req.replacementNumber)!, broken.unitId);
  if (!spare) throw new DomainError("Perangkat pengganti tidak ditemukan di unit ini");
  if (spare.status !== "available") throw new DomainError(`${spare.assetNumber} tidak tersedia di stok`);
  const before = stateOf(spare);
  await r.events.record({
    asset: spare,
    type: "handover",
    occurredAt,
    before,
    next: { ...before, status: "in_use", employeeId: broken.employeeId, picName: broken.picName, location: broken.location },
    note: `Pinjaman sementara selama ${broken.assetNumber} diperbaiki`,
    ticketNo: clean(req.ticketNo),
    correctsId: null,
    userId: session.userId,
    rule: null,
    docMode: "later",
    files: { signed: [], photos: [], other: [] },
  });
}

