import { DomainError } from "../../domain/asset";

const causeOf = (e: any) => e?.cause ?? e;

/** Runs a write and turns unique / foreign-key violations into friendly domain errors. */
export async function guarded<T>(run: () => Promise<T>, messages: { unique?: string; reference?: string }): Promise<T> {
  try {
    return await run();
  } catch (e) {
    const code = causeOf(e)?.code;
    if (code === "23505" && messages.unique) throw new DomainError(messages.unique);
    if (code === "23503" && messages.reference) throw new DomainError(messages.reference);
    throw e;
  }
}

/** Messages raised by our SQL functions/triggers (RAISE EXCEPTION, SQLSTATE P0001) are meant for the user. */
export function raisedMessage(e: unknown): string | null {
  const c = causeOf(e);
  return c?.code === "P0001" && typeof c.message === "string" ? c.message : null;
}

/** Row level security rejected a write: the row belongs to another unit. */
export const isRlsViolation = (e: unknown) => causeOf(e)?.code === "42501";
