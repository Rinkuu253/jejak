import { DomainError } from "../domain/asset";
import { EMAIL_KINDS, type EmailKind } from "../domain/values";
import { resolveEmployee } from "./employees";
import { NotFoundError } from "./errors";
import type { EmailEntry, EmailFilter, EmailRow, Repos, Session, UnitOfWork } from "./ports";
import { scopeUnit } from "./scope";

interface Deps { uow: UnitOfWork }
export interface EmailInput {
  address?: string;
  kind?: string;
  unitId?: string;
  /** Owner, or the person in charge of a shared mailbox: see EmployeeChoice. */
  employeeId?: string;
  picName?: string;
  picDepartment?: string;
  note?: string;
  active?: boolean;
}

export const listEmails = (d: Deps, s: Session, f: EmailFilter) =>
  d.uow(s, async (r) => {
    const unitId = scopeUnit(s, f.unitId);
    const [page, departments] = await Promise.all([r.emails.list({ ...f, unitId }), r.employees.departments(unitId)]);
    return { ...page, departments };
  });

export const getEmail = (d: Deps, s: Session, id: string) => d.uow(s, (r) => load(r, id));

async function load(r: Repos, id: string) {
  const row = await r.emails.get(id);
  if (!row) throw new NotFoundError("Email tidak ditemukan");
  return row;
}

async function entry(r: Repos, s: Session, i: EmailInput, current?: EmailRow): Promise<EmailEntry> {
  const address = i.address?.trim().toLowerCase();
  if (!address) throw new DomainError("Alamat email wajib diisi");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) throw new DomainError("Format email tidak valid, mis. nama@contoh.com");
  const kind = (i.kind ?? current?.kind ?? "personal") as EmailKind;
  if (!EMAIL_KINDS.includes(kind)) throw new DomainError("Jenis email tidak dikenali");

  const unitId = scopeUnit(s, i.unitId) ?? current?.unitId ?? s.homeUnitId;
  if (!(await r.units.get(unitId))) throw new DomainError("Unit tidak ditemukan");
  const employee = await resolveEmployee(r, { employeeId: i.employeeId, name: i.picName, department: i.picDepartment }, unitId, current?.employeeId);
  if (kind === "personal" && !employee) throw new DomainError("Pemakai wajib diisi. Untuk email yang dipakai ramai-ramai, pilih jenis Email bersama.");
  return { unitId, address, kind, employeeId: employee?.id ?? null, isActive: i.active ?? current?.isActive ?? true, note: i.note?.trim() || null };
}

export const createEmail = (d: Deps, s: Session, i: EmailInput) =>
  d.uow(s, async (r) => r.emails.create(await entry(r, s, i), s.userId));

export const updateEmail = (d: Deps, s: Session, id: string, i: EmailInput) =>
  d.uow(s, async (r) => r.emails.update(id, await entry(r, s, i, await load(r, id)), s.userId));

export const deleteEmail = (d: Deps, s: Session, id: string) =>
  d.uow(s, async (r) => {
    await load(r, id);
    await r.emails.remove(id);
  });
