import type { Session } from "./ports";

/** A unit-bound user is always pinned to their unit; others may pick one or see all. */
export function scopeUnit(session: Session, requested?: string): string | undefined {
  if (session.unitId) return session.unitId;
  return requested && requested !== "all" ? requested : undefined;
}
