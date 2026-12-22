import { randomBytes } from "node:crypto";
import { DomainError } from "../domain/asset";
import { sanitizePermissions } from "../domain/permissions";
import { ForbiddenError, NotFoundError } from "./errors";
import type { Repos, RoleRecord, Session, UnitOfWork, UserFilter } from "./ports";
import { requireGlobal } from "./scope";

export interface MasterDeps {
  uow: UnitOfWork;
  hashPassword: (plain: string) => Promise<string>;
}

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const orNull = (v: unknown) => text(v) || null;

// ---------------------------------------------------------------- users

export interface UserInput {
  fullName?: string;
  username?: string;
  email?: string;
  department?: string;
  password?: string;
  roleId?: string;
  unitId?: string;
  active?: boolean;
}

function validateIdentity(i: UserInput) {
  const username = text(i.username).toLowerCase();
  const email = text(i.email).toLowerCase() || null;
  if (!text(i.fullName)) throw new DomainError("Nama lengkap wajib diisi");
  if (!/^[a-z0-9._-]{3,32}$/.test(username)) throw new DomainError("Username 3–32 karakter: huruf, angka, titik, strip, atau underscore");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new DomainError("Format email tidak valid");
  return { fullName: text(i.fullName), username, email, department: orNull(i.department) };
}

const validatePassword = (p?: string) => {
  if (!p || p.length < 8) throw new DomainError("Password minimal 8 karakter");
  return p;
};

/** Loads a user the session may manage (RLS already hides other units for unit-bound sessions). */
async function managedUser(r: Repos, s: Session, id: string) {
  const user = await r.users.get(id);
  if (!user || (s.unitId && user.unitId !== s.unitId)) throw new NotFoundError("Pengguna tidak ditemukan");
  return user;
}

type Rights = Pick<RoleRecord, "allUnits" | "permissions">;

/**
 * Nobody manages an account, or hands out a role, that can do more than they can. A role that may edit roles in every
 * unit can already give itself anything, so it isn't compared menu by menu.
 */
function withinRights(s: Session, role: Rights) {
  if (s.allUnits && s.permissions.includes("roles.update")) return true;
  return (s.allUnits || !role.allUnits) && role.permissions.every((p) => s.permissions.includes(p));
}

async function mustOutrank(r: Repos, s: Session, user: { roleId: string }) {
  const role = await r.roles.get(user.roleId);
  if (!role || !withinRights(s, role)) throw new ForbiddenError("Akun ini punya akses lebih tinggi dari akunmu, jadi tidak bisa kamu ubah");
}

/** Roles this session may hand out. */
export const assignableRoles = async (d: MasterDeps, s: Session) => (await listRoles(d, s)).filter((r) => withinRights(s, r));

async function checkRoleAndUnit(r: Repos, s: Session, roleId?: string, unitId?: string) {
  if (roleId) {
    const role = await r.roles.get(roleId);
    if (!role) throw new DomainError("Role tidak ditemukan");
    if (!withinRights(s, role)) throw new ForbiddenError("Kamu tidak bisa memberi role yang aksesnya lebih tinggi dari role-mu");
  }
  if (unitId) {
    const unit = await r.units.get(unitId);
    if (!unit) throw new DomainError("Unit tidak ditemukan");
    if (!unit.isActive) throw new DomainError("Unit ini sudah nonaktif");
    if (s.unitId && unitId !== s.unitId) throw new ForbiddenError("Kamu hanya bisa mengelola pengguna di unit sendiri");
  }
}

export const listUsers = (d: MasterDeps, s: Session, f: UserFilter) =>
  d.uow(s, (r) => r.users.list({ ...f, unitId: s.unitId ?? f.unitId }));

export const getUser = (d: MasterDeps, s: Session, id: string) => d.uow(s, (r) => managedUser(r, s, id));

export async function createUser(d: MasterDeps, s: Session, i: UserInput) {
  const identity = validateIdentity(i);
  const passwordHash = await d.hashPassword(validatePassword(i.password));
  if (!i.roleId || !i.unitId) throw new DomainError("Role dan unit wajib dipilih");
  return d.uow(s, async (r) => {
    await checkRoleAndUnit(r, s, i.roleId, i.unitId);
    return r.users.create({ ...identity, passwordHash, roleId: i.roleId!, unitId: i.unitId!, isActive: i.active ?? true });
  });
}

export async function updateUser(d: MasterDeps, s: Session, id: string, i: UserInput) {
  const identity = validateIdentity(i);
  if (!i.roleId || !i.unitId) throw new DomainError("Role dan unit wajib dipilih");
  await d.uow(s, async (r) => {
    const current = await managedUser(r, s, id);
    await mustOutrank(r, s, current);
    const isActive = i.active ?? current.isActive;
    if (id === s.userId) {
      if (!isActive) throw new DomainError("Kamu tidak bisa menonaktifkan akunmu sendiri");
      if (i.roleId !== current.roleId) throw new DomainError("Kamu tidak bisa mengganti role akunmu sendiri");
      if (i.unitId !== current.unitId) throw new DomainError("Kamu tidak bisa memindahkan akunmu sendiri ke unit lain");
    }
    // Unchanged role / unit are not re-checked, so a scoped admin can still edit older accounts.
    await checkRoleAndUnit(r, s, i.roleId !== current.roleId ? i.roleId : undefined, i.unitId !== current.unitId ? i.unitId : undefined);
    await r.users.update(id, { ...identity, roleId: i.roleId, unitId: i.unitId, isActive });
  });
}

/** Returns a one-time temporary password for the admin to hand over; also lifts a login block and ends the account's sessions. */
export async function resetPassword(d: MasterDeps, s: Session, id: string) {
  const password = randomBytes(9).toString("base64url"); // 12 chars
  const passwordHash = await d.hashPassword(password);
  await d.uow(s, async (r) => {
    await mustOutrank(r, s, await managedUser(r, s, id));
    await r.users.update(id, { passwordHash, unlock: true, endSessions: true });
  });
  return { password };
}

export const deleteUser = (d: MasterDeps, s: Session, id: string) =>
  d.uow(s, async (r) => {
    await mustOutrank(r, s, await managedUser(r, s, id));
    if (id === s.userId) throw new DomainError("Kamu tidak bisa menghapus akunmu sendiri");
    await r.users.remove(id);
  });

// ---------------------------------------------------------------- roles

export interface RoleInput { name?: string; description?: string; allUnits?: boolean; permissions?: string[] }

async function validateRole(r: Repos, i: RoleInput) {
  const name = text(i.name);
  if (name.length < 2 || name.length > 40) throw new DomainError("Nama role 2–40 karakter");
  return {
    name,
    description: orNull(i.description),
    allUnits: !!i.allUnits,
    permissions: sanitizePermissions(i.permissions ?? [], await r.roles.menus()),
  };
}

export const listRoles = (d: MasterDeps, s: Session) => d.uow(s, (r) => r.roles.list());
export const listMenus = (d: MasterDeps, s: Session) => d.uow(s, (r) => r.roles.menus());

export function createRole(d: MasterDeps, s: Session, i: RoleInput) {
  requireGlobal(s);
  return d.uow(s, async (r) => r.roles.create(await validateRole(r, i)));
}

export function updateRole(d: MasterDeps, s: Session, id: string, i: RoleInput) {
  requireGlobal(s);
  return d.uow(s, async (r) => {
    if (!(await r.roles.get(id))) throw new NotFoundError("Role tidak ditemukan");
    const next = await validateRole(r, i);
    if (id === s.roleId) {
      // Don't let admins lock themselves out of this page or of cross-unit access.
      if (!next.permissions.includes("roles.view") || !next.permissions.includes("roles.update")) {
        throw new DomainError("Role milikmu sendiri harus tetap bisa melihat dan mengubah role");
      }
      if (!next.allUnits) throw new DomainError("Role milikmu sendiri harus tetap punya akses semua unit");
    }
    await r.roles.update(id, next);
  });
}

export function deleteRole(d: MasterDeps, s: Session, id: string) {
  requireGlobal(s);
  return d.uow(s, async (r) => {
    const role = await r.roles.get(id);
    if (!role) throw new NotFoundError("Role tidak ditemukan");
    if (role.isSystem) throw new DomainError("Role bawaan tidak bisa dihapus. Ubah hak aksesnya saja.");
    if (id === s.roleId) throw new DomainError("Kamu tidak bisa menghapus role milikmu sendiri");
    if (role.userCount > 0) throw new DomainError(`Role masih dipakai ${role.userCount} pengguna. Pindahkan penggunanya dulu.`);
    await r.roles.remove(id);
  });
}

// ---------------------------------------------------------------- units

export interface UnitInput { name?: string; code?: string; note?: string; active?: boolean }

function validateUnit(i: UnitInput) {
  const name = text(i.name);
  const code = text(i.code).toUpperCase();
  if (!name) throw new DomainError("Nama unit wajib diisi");
  if (!/^[A-Z0-9]{1,10}$/.test(code)) throw new DomainError("Kode unit 1–10 huruf atau angka, tanpa spasi");
  return { name, code, note: orNull(i.note), isActive: i.active ?? true };
}

export const listUnits = (d: MasterDeps, s: Session) => d.uow(s, (r) => r.units.details(s.unitId));

export function createUnit(d: MasterDeps, s: Session, i: UnitInput) {
  requireGlobal(s);
  const data = validateUnit(i);
  return d.uow(s, (r) => r.units.create(data));
}

export function updateUnit(d: MasterDeps, s: Session, id: string, i: UnitInput) {
  requireGlobal(s);
  const data = validateUnit(i);
  return d.uow(s, async (r) => {
    const unit = await r.units.get(id);
    if (!unit) throw new NotFoundError("Unit tidak ditemukan");
    if (id === s.homeUnitId && !data.isActive) throw new DomainError("Kamu tidak bisa menonaktifkan unitmu sendiri");
    if (data.code !== unit.code && unit.assetCount > 0) {
      throw new DomainError("Kode unit tidak bisa diganti karena sudah dipakai di nomor aset dan dokumen");
    }
    await r.units.update(id, data);
  });
}

export function deleteUnit(d: MasterDeps, s: Session, id: string) {
  requireGlobal(s);
  return d.uow(s, async (r) => {
    const unit = await r.units.get(id);
    if (!unit) throw new NotFoundError("Unit tidak ditemukan");
    if (unit.userCount > 0 || unit.assetCount > 0) {
      throw new DomainError(`Unit masih punya ${unit.userCount} pengguna dan ${unit.assetCount} aset. Nonaktifkan saja unitnya.`);
    }
    await r.units.remove(id);
  });
}
