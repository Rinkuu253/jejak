import { createHash } from "node:crypto";
import { DomainError } from "../domain/asset";
import { checkNewPassword } from "../domain/password";
import { AuthError, TooManyAttemptsError } from "./errors";
import type { AuthGateway, Session, TokenClaims, UnitOfWork } from "./ports";

interface PasswordCheck {
  auth: AuthGateway;
  verifyPassword: (plain: string, hash: string) => Promise<boolean>;
  hashPassword: (plain: string) => Promise<string>;
  signToken: (userId: string, version: number) => Promise<string>;
}

// Same message for unknown user / wrong password / inactive so accounts can't be probed.
const WRONG = "Username atau password salah. Coba lagi.";

let decoy: Promise<string> | undefined;

/** The attempt is counted before the password is checked, so attempts sent at the same time can't slip past the limit. */
async function takeAttempt(auth: AuthGateway, account: string, ip: string | null) {
  const wait = await auth.beginAttempt(account, ip);
  if (wait > 0) throw new TooManyAttemptsError(wait);
}

export async function login(deps: PasswordCheck, identifier: string, password: string, ip: string | null) {
  const typed = identifier.trim();
  if (!typed) throw new DomainError("Isi username atau email dulu.");
  if (!password) throw new DomainError("Isi password dulu.");

  const rec = await deps.auth.findLogin(typed);
  // Unknown names are limited and take as long as real ones, so neither tells which accounts exist.
  await takeAttempt(deps.auth, rec?.id ?? createHash("sha256").update(typed.toLowerCase()).digest("hex"), ip);
  const hash = rec?.passwordHash ?? (await (decoy ??= deps.hashPassword(crypto.randomUUID())));
  const ok = await deps.verifyPassword(password, hash);
  if (!rec || !ok || !rec.isActive || (!rec.unitActive && !rec.allUnits)) throw new AuthError(WRONG);

  const version = await deps.auth.attemptSucceeded(rec.id, ip);
  const user = await deps.auth.findSession({ userId: rec.id, version, id: null });
  if (!user) throw new AuthError(WRONG);
  return { token: await deps.signToken(rec.id, version), user };
}

/** Ends this session only; the person's other devices stay signed in. */
export async function logout(auth: AuthGateway, claims: TokenClaims | null) {
  if (claims?.id) await auth.revokeToken(claims.id, claims.expiresAt);
}

/** Signed-in user changes their own password. Every other session ends; the returned token replaces this one. */
export async function changePassword(deps: PasswordCheck & { uow: UnitOfWork }, s: Session, current: string, next: string, ip: string | null) {
  if (!current) throw new DomainError("Isi password sekarang dulu.");
  checkNewPassword(next, [s.username, s.name]);
  if (next === current) throw new DomainError("Password baru harus berbeda dari password sekarang.");
  const rec = await deps.auth.findLogin(s.username);
  if (!rec || rec.id !== s.userId) throw new AuthError("Sesi tidak valid. Masuk lagi.");
  await takeAttempt(deps.auth, rec.id, ip);
  if (!(await deps.verifyPassword(current, rec.passwordHash))) throw new DomainError("Password sekarang salah.");
  const passwordHash = await deps.hashPassword(next);
  await deps.uow(s, (r) => r.users.update(s.userId, { passwordHash, endSessions: true }));
  return { token: await deps.signToken(s.userId, await deps.auth.attemptSucceeded(s.userId, ip)) };
}
