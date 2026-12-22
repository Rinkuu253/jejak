import { ForbiddenError } from "./errors";
import type { Session } from "./ports";

/** A unit-bound user is always pinned to their unit; others may pick one or see all. */
export function scopeUnit(session: Session, requested?: string): string | undefined {
  if (session.unitId) return session.unitId;
  return requested && requested !== "all" ? requested : undefined;
}

/** Sessions limited to one unit (role without "Semua unit") cannot touch other units or global settings. */
export function requireGlobal(s: Session) {
  if (s.unitId) throw new ForbiddenError("Hanya role dengan akses semua unit yang bisa mengubah ini");
}
