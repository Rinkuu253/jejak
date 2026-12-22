import { DomainError } from "../domain/asset";
import { isCriticality, isNumberText, isTemporaryAssetNumber, MASTER_COLUMNS, parseCondition, STATE_COLUMNS, type ImportRow, type MasterKey } from "../domain/asset-import";
import { ASSET_CONDITIONS } from "../domain/values";
import { employeeForUser, resolveEmployee } from "./employees";
import { NotFoundError } from "./errors";
import { scopeUnit } from "./scope";
import type { ImportIssue, ImportReport, Session, UnitOfWork } from "./ports";

export const MAX_IMPORT_ROWS = 5000;

export interface ImportRequest {
  rows: ImportRow[];
  unknownHeaders: string[];
  /** Unit picked in the top bar; used when a row leaves "Kode Unit" empty. */
  unitId?: string;
  dryRun: boolean;
}

/** Thrown inside the transaction to roll a dry run back after it has done all the work. */
class DryRun extends Error {
  constructor(readonly report: ImportReport) {
    super("dry run");
  }
}

const filled = (v?: string) => (v && v.trim() ? v.trim() : undefined);

export async function importAssets(deps: { uow: UnitOfWork }, s: Session, req: ImportRequest): Promise<ImportReport> {
  if (req.rows.length === 0) throw new DomainError("File tidak berisi baris data. Isi mulai baris ke-2 di sheet \"Aset\".");
  if (req.rows.length > MAX_IMPORT_ROWS) throw new DomainError(`Maksimal ${MAX_IMPORT_ROWS} baris per file. Pecah filenya dulu.`);

  try {
    return await deps.uow(s, async (r) => {
      const issues: ImportIssue[] = req.unknownHeaders.map((h) => ({ row: null, level: "info", message: `Kolom "${h}" tidak dikenali dan diabaikan.` }));
      const add = (row: number, level: ImportIssue["level"], message: string) => issues.push({ row, level, message });

      const units = await r.units.list(s.unitId);
      const fallback = units.find((u) => u.id === (scopeUnit(s, req.unitId) ?? s.homeUnitId));
      const byNumber = new Map<string, { row: ImportRow; unit: { id: string; code: string } }>();

      for (const row of req.rows) {
        const number = filled(row.asset_number);
        if (!number) {
          add(row.row, "error", "Nomor aset kosong; baris dilewati.");
          continue;
        }
        const code = (filled(row.unit_code) ?? fallback?.code ?? "").toUpperCase();
        const unit = units.find((u) => u.code === code);
        if (!unit) {
          add(row.row, "error", code ? `Kode unit "${code}" tidak ada, nonaktif, atau bukan unit kamu; baris dilewati.` : "Kode unit kosong; pilih unit di atas atau isi kolom Kode Unit.");
          continue;
        }
        const earlier = byNumber.get(number);
        if (earlier) add(row.row, "warning", `${number} juga ada di baris ${earlier.row.row}; baris ini yang dipakai.`);
        if (!isCriticality(row.asset_criticality)) add(row.row, "warning", `Tingkat kritis "${row.asset_criticality}" bukan Low/Medium/High; dikosongkan.`);
        if (!isNumberText(row.net_book_value)) add(row.row, "warning", `Nilai buku "${row.net_book_value}" bukan angka; dikosongkan.`);
        if (parseCondition(row.condition) === null) add(row.row, "warning", `Kondisi "${row.condition}" tidak dikenali; diabaikan.`);
        byNumber.set(number, { row: { ...row, asset_number: number }, unit });
      }

      const numbers = [...byNumber.keys()];
      const before = await r.imports.existing(numbers);
      await r.imports.stage(
        [...byNumber.values()].map(({ row, unit }) => ({
          ...Object.fromEntries(MASTER_COLUMNS.map((c) => [c.key, filled(row[c.key]) ?? null])),
          unit_code: unit.code,
        })),
      );
      const counts = await r.imports.run(s.userId);
      if (counts.skipped > 0) {
        issues.push({ row: null, level: "error", message: `${counts.skipped} nomor aset sudah dipakai di unit lain, jadi dilewati.` });
      }

      // Starting PIC / location / condition only for assets this file created; existing ones change via Catat perubahan.
      const after = await r.imports.existing(numbers);
      let assigned = 0;
      let ignoredState = 0;
      for (const [number, { row, unit }] of byNumber) {
        const hasState = STATE_COLUMNS.some((c) => filled(row[c.key]));
        if (!hasState) continue;
        if (before.has(number)) {
          ignoredState++;
          continue;
        }
        const created = after.get(number);
        if (!created) continue;
        let employeeId: string | null = null;
        const holder = filled(row.pic);
        if (holder) {
          // A Jejak username or email still works; anything else is a name from (or for) the employee list.
          const user = await r.users.findByLogin(holder);
          try {
            if (user) employeeId = await employeeForUser(r, user);
            else if (holder.includes("@")) add(row.row, "warning", `Pemakai "${holder}" tidak ditemukan; aset masuk sebagai stok.`);
            else {
              const e = (await resolveEmployee(r, { name: holder }, unit.id))!;
              employeeId = e.id;
              if (e.isNew) add(row.row, "info", `"${e.fullName}" belum terdaftar, jadi didaftarkan sebagai karyawan baru.`);
            }
          } catch (e) {
            if (!(e instanceof DomainError)) throw e;
            add(row.row, "warning", `${e.message} Aset masuk sebagai stok.`);
          }
        }
        await r.imports.setStartingState(created.id, s.userId, {
          employeeId,
          unitId: unit.id,
          location: filled(row.location),
          condition: parseCondition(row.condition) ?? undefined,
          accessories: filled(row.accessories),
        });
        if (employeeId) assigned++;
      }
      if (ignoredState > 0) {
        issues.push({
          row: null,
          level: "info",
          message: `${ignoredState} aset sudah ada: kolom pemakai, lokasi, kondisi dan kelengkapan diabaikan. Ubah lewat Catat perubahan supaya tercatat di riwayat.`,
        });
      }

      const report: ImportReport = { dryRun: req.dryRun, total: req.rows.length, ...counts, assigned, issues };
      if (req.dryRun) throw new DryRun(report);
      return report;
    });
  } catch (e) {
    if (e instanceof DryRun) return e.report;
    throw e;
  }
}

export interface NewAssetInput {
  /** Same fields as the Excel template; unit_code is ignored, the unit comes from unitId. */
  fields: Partial<Record<MasterKey, string>>;
  unitId?: string;
  /** Holder: picked from the employee list (employeeId) or typed; an unknown name is registered. */
  picName?: string;
  employeeId?: string;
  picDepartment?: string;
  location?: string;
  condition?: string;
  accessories?: string;
}

/**
 * One asset from the "Tambah aset" form. Goes through the same staging + import_asset_master path as Excel,
 * but refuses an existing number instead of updating it.
 */
export async function createAsset(deps: { uow: UnitOfWork }, s: Session, input: NewAssetInput): Promise<{ assetNumber: string }> {
  const number = filled(input.fields.asset_number);
  if (!number) throw new DomainError("Nomor aset wajib diisi.");
  if (!isCriticality(input.fields.asset_criticality)) throw new DomainError("Tingkat kritis harus Low, Medium, atau High.");
  if (!isNumberText(input.fields.net_book_value)) throw new DomainError("Nilai buku harus angka, mis. 1250000.");
  const condition = filled(input.condition);
  if (condition && !(ASSET_CONDITIONS as readonly string[]).includes(condition)) throw new DomainError("Kondisi tidak dikenali.");

  return deps.uow(s, async (r) => {
    const units = await r.units.list(s.unitId);
    const unit = units.find((u) => u.id === (scopeUnit(s, input.unitId) ?? s.homeUnitId));
    if (!unit) throw new DomainError("Pilih unit pemilik aset.");

    if ((await r.imports.existing([number])).has(number)) {
      throw new DomainError(`Nomor aset ${number} sudah ada. Ubah datanya lewat impor Excel, atau catat perubahan di halaman aset.`);
    }

    await r.imports.stage([
      {
        ...Object.fromEntries(MASTER_COLUMNS.map((c) => [c.key, filled(input.fields[c.key]) ?? null])),
        asset_number: number,
        unit_code: unit.code,
      },
    ]);
    const counts = await r.imports.run(s.userId);
    // Not visible above but rejected by the unique index: the number belongs to a unit this user can't see.
    if (counts.inserted !== 1) throw new DomainError(`Nomor aset ${number} sudah dipakai di unit lain.`);

    const created = (await r.imports.existing([number])).get(number)!;
    const holder = await resolveEmployee(r, { employeeId: input.employeeId, name: input.picName, department: input.picDepartment }, unit.id);
    await r.imports.setStartingState(created.id, s.userId, {
      employeeId: holder?.id ?? null,
      unitId: unit.id,
      location: filled(input.location),
      condition,
      accessories: filled(input.accessories),
      note: "Data awal saat aset ditambahkan",
    });
    return { assetNumber: number };
  });
}

/**
 * "Ubah data" on the asset page: replaces the master fields of one asset (a blank field clears it).
 * Same staging path as an Excel re-import. PIC, location and condition are not here; they change through events.
 */
export async function updateAsset(deps: { uow: UnitOfWork }, s: Session, assetNumber: string, fields: Partial<Record<MasterKey, string>>): Promise<{ assetNumber: string }> {
  if (!isCriticality(fields.asset_criticality)) throw new DomainError("Tingkat kritis harus Low, Medium, atau High.");
  if (!isNumberText(fields.net_book_value)) throw new DomainError("Nilai buku harus angka, mis. 1250000.");

  return deps.uow(s, async (r) => {
    const asset = await r.assets.findByNumber(assetNumber);
    if (!asset || (s.unitId && s.unitId !== asset.unitId)) throw new NotFoundError("Aset tidak ditemukan");
    const unit = (await r.units.list(s.unitId)).find((u) => u.id === asset.unitId);
    if (!unit) throw new DomainError("Unit aset ini nonaktif. Aktifkan unitnya dulu.");

    // A temporary number from the PM tool ("ACM-TMP-<BIOS serial>") may be replaced by the real one, once.
    const newNumber = filled(fields.asset_number);
    if (newNumber && newNumber !== asset.assetNumber) {
      if (!isTemporaryAssetNumber(asset.assetNumber)) throw new DomainError("Nomor aset tidak bisa diganti.");
      if ((await r.imports.existing([newNumber])).has(newNumber)) throw new DomainError(`Nomor aset ${newNumber} sudah dipakai.`);
      await r.assets.renumber(asset.id, newNumber);
      asset.assetNumber = newNumber;
    }

    const parent = filled(fields.parent_asset_number);
    if (parent === asset.assetNumber) throw new DomainError("Aset induk tidak boleh aset ini sendiri.");
    if (parent && !(await r.imports.existing([parent])).has(parent)) throw new DomainError(`Aset induk ${parent} tidak ditemukan.`);

    await r.imports.stage([
      {
        ...Object.fromEntries(MASTER_COLUMNS.map((c) => [c.key, filled(fields[c.key]) ?? null])),
        asset_number: asset.assetNumber,
        unit_code: unit.code,
      },
    ]);
    const counts = await r.imports.run(s.userId);
    if (counts.updated !== 1) throw new DomainError("Data aset gagal disimpan. Muat ulang halaman lalu coba lagi.");
    if (!parent && asset.parentAssetNumber) await r.imports.clearParent(asset.id);
    return { assetNumber: asset.assetNumber };
  });
}
