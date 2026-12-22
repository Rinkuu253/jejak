import { DomainError } from "../domain/asset";
import { LICENSE_TARGETS, type LicenseTarget } from "../domain/values";
import { resolveEmployee } from "./employees";
import { NotFoundError } from "./errors";
import type { LicenseEntry, LicenseFilter, LicenseRow, LicenseTargetRef, Repos, Session, UnitOfWork } from "./ports";
import { scopeUnit } from "./scope";

interface Deps { uow: UnitOfWork }
export interface LicenseInput {
  name?: string;
  vendor?: string;
  target?: string;
  unitId?: string;
  seats?: number;
  startDate?: string;
  expiresAt?: string;
  contractNo?: string;
  note?: string;
}
/** One of these, matching the licence's target. A typed employee name works like in the other forms. */
export interface AssignInput { assetId?: string; emailId?: string; employeeId?: string; picName?: string; picDepartment?: string }

const text = (v?: string) => v?.trim() || null;

function day(v: string | undefined, label: string) {
  const d = text(v);
  if (d && (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d)) || new Date(d).toISOString().slice(0, 10) !== d)) throw new DomainError(`${label} tidak valid`);
  return d;
}

export const listLicenses = (d: Deps, s: Session, f: LicenseFilter) => d.uow(s, (r) => r.licenses.list({ ...f, unitId: scopeUnit(s, f.unitId) }));

export const licenseVendors = (d: Deps, s: Session) => d.uow(s, (r) => r.licenses.vendors());

async function load(r: Repos, id: string) {
  const row = await r.licenses.get(id);
  if (!row) throw new NotFoundError("Lisensi tidak ditemukan");
  return row;
}

export const getLicense = (d: Deps, s: Session, id: string) =>
  d.uow(s, async (r) => ({ license: await load(r, id), assignments: await r.licenses.assignments(id) }));

/** Choices for "Pasang lisensi": employees for an employee licence, else the assets or emails without it. */
export const licenseOptions = (d: Deps, s: Session, id: string) =>
  d.uow(s, async (r) => {
    const l = await load(r, id);
    if (l.target !== "employee") return { candidates: await r.licenses.candidates(l), employees: [], departments: [] };
    const [employees, departments] = await Promise.all([r.employees.options(s.permissions.includes("assets.view")), r.employees.departments(l.unitId)]);
    return { candidates: [], employees, departments };
  });

async function entry(r: Repos, s: Session, i: LicenseInput, current?: LicenseRow): Promise<LicenseEntry> {
  const name = text(i.name);
  if (!name) throw new DomainError("Nama lisensi wajib diisi");
  const target = (i.target || current?.target) as LicenseTarget | undefined;
  if (!target || !LICENSE_TARGETS.includes(target)) throw new DomainError("Pilih lisensi ini dipasang ke apa");
  const seats = i.seats ?? current?.seats;
  if (!seats || !Number.isInteger(seats) || seats < 1 || seats > 1_000_000) throw new DomainError("Jumlah lisensi harus angka bulat, minimal 1");
  const startDate = day(i.startDate, "Tanggal mulai");
  const expiresAt = day(i.expiresAt, "Tanggal habis");
  if (startDate && expiresAt && expiresAt < startDate) throw new DomainError("Tanggal habis tidak boleh sebelum tanggal mulai");
  const unitId = scopeUnit(s, i.unitId) ?? current?.unitId ?? s.homeUnitId;
  if (!(await r.units.get(unitId))) throw new DomainError("Unit tidak ditemukan");
  if (current && current.used > 0 && (target !== current.target || unitId !== current.unitId)) {
    throw new DomainError("Unit dan tujuan pemasangan tidak bisa diganti selama lisensinya masih terpasang. Lepas dulu semuanya.");
  }
  return { unitId, name, vendor: text(i.vendor), category: target === "email" ? "email" : "software", target, seats, startDate, expiresAt, contractNo: text(i.contractNo), note: text(i.note) };
}

export const createLicense = (d: Deps, s: Session, i: LicenseInput) => d.uow(s, async (r) => r.licenses.create(await entry(r, s, i), s.userId));

export const updateLicense = (d: Deps, s: Session, id: string, i: LicenseInput) =>
  d.uow(s, async (r) => r.licenses.update(id, await entry(r, s, i, await load(r, id)), s.userId));

export const deleteLicense = (d: Deps, s: Session, id: string) =>
  d.uow(s, async (r) => {
    const l = await load(r, id);
    if (l.used > 0) throw new DomainError(`Lisensi ini masih terpasang di ${l.used} tempat. Lepas dulu semuanya.`);
    await r.licenses.remove(id);
  });

/** Going over the bought number is allowed: the list shows it, so the shortage is visible instead of unrecorded. */
export const assignLicense = (d: Deps, s: Session, id: string, i: AssignInput) =>
  d.uow(s, async (r) => {
    const l = await load(r, id);
    let ref: LicenseTargetRef;
    if (l.target === "employee") {
      const e = await resolveEmployee(r, { employeeId: i.employeeId, name: i.picName, department: i.picDepartment }, l.unitId);
      if (!e) throw new DomainError("Nama pemakai wajib diisi");
      ref = { employeeId: e.id };
    } else {
      const chosen = l.target === "asset" ? i.assetId : i.emailId;
      if (!chosen) throw new DomainError(l.target === "asset" ? "Pilih asetnya dulu" : "Pilih akun emailnya dulu");
      if (!(await r.licenses.candidates(l)).some((c) => c.id === chosen)) {
        throw new DomainError("Pilihan ini tidak aktif, bukan di unit yang sama, atau sudah punya lisensi ini");
      }
      ref = l.target === "asset" ? { assetId: chosen } : { emailId: chosen };
    }
    await r.licenses.assign(id, ref, s.userId);
  });

export const releaseLicense = (d: Deps, s: Session, id: string, assignmentId: string) =>
  d.uow(s, async (r) => {
    await load(r, id);
    await r.licenses.release(id, assignmentId);
  });
