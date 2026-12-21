import { DomainError } from "../domain/asset";
import { AuthError } from "./errors";
import type { AuthGateway, Session, UnitOfWork } from "./ports";

interface Deps {
  auth: AuthGateway;
  verifyPassword: (plain: string, hash: string) => Promise<boolean>;
  signToken: (userId: string) => Promise<string>;
}

// Same message for unknown user / wrong password / inactive so accounts can't be probed.
const WRONG = "Username atau password salah. Coba lagi.";

export async function login(deps: Deps, identifier: string, password: string) {
  if (!identifier.trim()) throw new DomainError("Isi username atau email dulu.");
  if (!password) throw new DomainError("Isi password dulu.");

  const rec = await deps.auth.findLogin(identifier.trim());
  if (!rec) throw new AuthError(WRONG);
  if (rec.lockedUntil && rec.lockedUntil > new Date()) {
    const minutes = Math.max(1, Math.ceil((rec.lockedUntil.getTime() - Date.now()) / 60_000));
    throw new AuthError(`Akun terkunci karena terlalu banyak percobaan. Coba lagi dalam ${minutes} menit atau hubungi admin IT.`);
  }

  const ok = await deps.verifyPassword(password, rec.passwordHash);
  await deps.auth.recordAttempt(rec.id, ok);
  if (!ok || !rec.isActive || (!rec.unitActive && !rec.allUnits)) throw new AuthError(WRONG);

  const user = await deps.auth.findSession(rec.id);
  if (!user) throw new AuthError(WRONG);
  return { token: await deps.signToken(rec.id), user };
}

interface PasswordDeps {
  auth: AuthGateway;
  uow: UnitOfWork;
  verifyPassword: (plain: string, hash: string) => Promise<boolean>;
  hashPassword: (plain: string) => Promise<string>;
}

/** Signed-in user changes their own password. A wrong current password counts toward the lockout. */
export async function changePassword(deps: PasswordDeps, s: Session, current: string, next: string) {
  if (!current) throw new DomainError("Isi password sekarang dulu.");
  if (next.length < 8) throw new DomainError("Password baru minimal 8 karakter.");
  if (next === current) throw new DomainError("Password baru harus berbeda dari password sekarang.");
  const rec = await deps.auth.findLogin(s.username);
  if (!rec || rec.id !== s.userId) throw new AuthError("Sesi tidak valid. Masuk lagi.");
  if (!(await deps.verifyPassword(current, rec.passwordHash))) {
    await deps.auth.recordAttempt(rec.id, false);
    throw new DomainError("Password sekarang salah.");
  }
  const passwordHash = await deps.hashPassword(next);
  await deps.uow(s, (r) => r.users.update(s.userId, { passwordHash }));
}
