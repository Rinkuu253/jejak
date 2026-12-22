import { DomainError } from "../domain/asset";
import { NotFoundError } from "./errors";
import type { EmployeeEntry, EmployeeFilter, EmployeeRef, EmployeeRow, Person, Repos, Session, UnitOfWork } from "./ports";
import { scopeUnit } from "./scope";

interface Deps { uow: UnitOfWork }
export interface EmployeeInput { fullName?: string; employeeNo?: string; department?: string; jobTitle?: string; unitId?: string; note?: string; active?: boolean }
/** What a form sends for a person: an id when one was picked from the list, and always the name as shown. */
export interface EmployeeChoice { employeeId?: string; name?: string; department?: string }

const text = (v?: string) => v?.trim().replace(/\s+/g, " ") || null;
const same = (a?: string | null, b?: string | null) => (a ?? "").toLowerCase() === (b ?? "").toLowerCase();
const describe = (e: EmployeeRef) => [e.department, e.employeeNo && `NIK ${e.employeeNo}`].filter(Boolean).join(", ") || "tanpa departemen";

/**
 * Turns a typed or picked name into an employee, registering a name that is new in the unit.
 * One active match is that person; with several we ask instead of guessing. `currentId` is the employee already linked,
 * kept when the name didn't change (also when they are inactive or belong to another unit).
 */
export async function resolveEmployee(r: Repos, c: EmployeeChoice, unitId: string, currentId?: string | null): Promise<{ id: string; fullName: string; isNew: boolean } | null> {
  const name = text(c.name);
  if (!name) return null;
  if (name.length > 120) throw new DomainError("Nama maksimal 120 huruf");
  const found = (e: EmployeeRef) => ({ id: e.id, fullName: e.fullName, isNew: false });

  const pickedId = c.employeeId || currentId;
  const picked = pickedId ? await r.employees.get(pickedId) : null;
  if (picked && same(picked.fullName, name)) {
    if (!picked.isActive && picked.id !== currentId) throw new DomainError(`${picked.fullName} sudah nonaktif di daftar Karyawan`);
    return found(picked);
  }

  const matches = await r.employees.byName(name, unitId);
  const active = matches.filter((e) => e.isActive);
  if (active.length === 1) return found(active[0]);
  if (active.length > 1) {
    throw new DomainError(`Ada ${active.length} karyawan bernama ${name} (${active.map(describe).join("; ")}). Pilih orangnya dari daftar.`);
  }
  if (matches.length) throw new DomainError(`${matches[0].fullName} sudah nonaktif di daftar Karyawan. Aktifkan dulu di menu Karyawan.`);
  const id = await r.employees.create({ unitId, fullName: name, employeeNo: null, department: text(c.department), jobTitle: null, isActive: true, note: null });
  return { id, fullName: name, isNew: true };
}

/** The employee behind a Jejak account (Excel import by username or email). */
export async function employeeForUser(r: Repos, user: Person): Promise<string> {
  const linked = await r.employees.byUser(user.id);
  if (linked) return linked.id;
  const e = (await resolveEmployee(r, { name: user.fullName, department: user.department ?? undefined }, user.unitId))!;
  await r.employees.linkUser(e.id, user.id);
  return e.id;
}

export const listEmployees = (d: Deps, s: Session, f: EmployeeFilter) =>
  d.uow(s, async (r) => {
    const unitId = scopeUnit(s, f.unitId);
    const [page, departments] = await Promise.all([r.employees.list({ ...f, unitId }), r.employees.departments(unitId)]);
    return { ...page, departments };
  });

export const employeeOptions = (d: Deps, s: Session) =>
  d.uow(s, async (r) => {
    const unitId = s.unitId ?? undefined;
    const [departments, jobTitles, employees] = await Promise.all([
      r.employees.departments(unitId),
      r.employees.jobTitles(),
      r.employees.options(s.permissions.includes("assets.view")),
    ]);
    return { departments, jobTitles, employees };
  });

async function load(r: Repos, id: string): Promise<EmployeeRow> {
  const row = await r.employees.get(id);
  if (!row) throw new NotFoundError("Karyawan tidak ditemukan");
  return row;
}

/** Someone from another unit who holds an asset here can be seen, but only their own unit may change them. */
async function loadOwn(r: Repos, s: Session, id: string) {
  const row = await load(r, id);
  if (s.unitId && row.unitId !== s.unitId) throw new DomainError("Karyawan ini milik unit lain, jadi hanya bisa dilihat");
  return row;
}

export const getEmployee = (d: Deps, s: Session, id: string) =>
  d.uow(s, async (r) => {
    const employee = await load(r, id);
    const h = await r.employees.holdings(id);
    return {
      employee,
      assets: s.permissions.includes("assets.view") ? h.assets : [],
      emails: s.permissions.includes("email.view") ? h.emails : [],
      licenses: s.permissions.includes("licenses.view") ? h.licenses : [],
    };
  });

async function entry(r: Repos, s: Session, i: EmployeeInput, current?: EmployeeRow): Promise<EmployeeEntry> {
  const fullName = text(i.fullName);
  if (!fullName) throw new DomainError("Nama wajib diisi");
  if (fullName.length > 120) throw new DomainError("Nama maksimal 120 huruf");
  const unitId = scopeUnit(s, i.unitId) ?? current?.unitId ?? s.homeUnitId;
  if (!(await r.units.get(unitId))) throw new DomainError("Unit tidak ditemukan");
  const e = {
    unitId,
    fullName,
    employeeNo: text(i.employeeNo),
    department: text(i.department),
    jobTitle: text(i.jobTitle),
    isActive: i.active ?? current?.isActive ?? true,
    note: i.note?.trim() || null,
  };
  // Two people may share a name, but then something visible has to tell them apart.
  const changed = !current || !same(current.fullName, fullName) || !same(current.department, e.department) || !same(current.employeeNo, e.employeeNo) || current.unitId !== unitId;
  const twin = changed && (await r.employees.byName(fullName, unitId)).find((x) => x.id !== current?.id && same(x.department, e.department) && (same(x.employeeNo, e.employeeNo) || !x.employeeNo || !e.employeeNo));
  if (twin) {
    throw new DomainError(`${twin.fullName} (${describe(twin)}${twin.isActive ? "" : ", nonaktif"}) sudah terdaftar. Kalau orangnya beda, isi departemen yang berbeda atau NIK keduanya.`);
  }
  return e;
}

export const createEmployee = (d: Deps, s: Session, i: EmployeeInput) => d.uow(s, async (r) => r.employees.create(await entry(r, s, i)));

export const updateEmployee = (d: Deps, s: Session, id: string, i: EmployeeInput) =>
  d.uow(s, async (r) => r.employees.update(id, await entry(r, s, i, await loadOwn(r, s, id))));

export const mergeEmployee = (d: Deps, s: Session, id: string, intoId: string) =>
  d.uow(s, async (r) => {
    if (id === intoId) throw new DomainError("Pilih karyawan lain sebagai tujuan");
    await loadOwn(r, s, id);
    await loadOwn(r, s, intoId);
    await r.employees.merge(id, intoId);
  });

export const deleteEmployee = (d: Deps, s: Session, id: string) =>
  d.uow(s, async (r) => {
    await loadOwn(r, s, id);
    await r.employees.remove(id);
  });
