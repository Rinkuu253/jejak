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

/** Text Postgres can't read as the column's type (a malformed UUID, number or date, or a NUL character). */
export const isInvalidInput = (e: unknown) => ["22P02", "22007", "22008", "22021", "22003"].includes(causeOf(e)?.code);

/**
 * What the server log may say about an error. A failed query's own message lists its parameters (password hashes,
 * recovery keys), and Postgres' detail quotes the row, so only the SQL text and the cause's message are used.
 */
export function describeForLog(e: unknown): string {
  const err = e as { query?: unknown; stack?: string; message?: string };
  if (typeof err?.query !== "string") return err?.stack ?? String(e);
  const c = causeOf(e);
  return `${c?.code ?? "?"} ${c === e ? "query failed" : c?.message}\n  query: ${err.query}`;
}
