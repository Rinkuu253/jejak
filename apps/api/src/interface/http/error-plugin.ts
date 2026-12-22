import { randomUUID } from "node:crypto";
import { Elysia } from "elysia";
import { AuthError, ForbiddenError, NotFoundError, StorageError, TooManyAttemptsError } from "../../application/errors";
import { DomainError } from "../../domain/asset";
import { describeForLog, isInvalidInput, isRlsViolation, raisedMessage } from "../../infrastructure/db/errors";

/**
 * Maps application and database errors to HTTP statuses for every route, including plugins.
 * Anything unexpected gets a general message and a reference code; the details only go to the server log.
 */
export const errorPlugin = new Elysia({ name: "errors" }).onError({ as: "global" }, ({ error, code, set, request }) => {
  if (error instanceof DomainError) return ((set.status = 400), { message: error.message });
  if (error instanceof AuthError) return ((set.status = 401), { message: error.message });
  if (error instanceof TooManyAttemptsError) {
    set.headers["retry-after"] = String(error.waitSeconds);
    return ((set.status = 429), { message: error.message });
  }
  if (error instanceof ForbiddenError) return ((set.status = 403), { message: error.message });
  if (error instanceof NotFoundError) return ((set.status = 404), { message: error.message });
  if (error instanceof StorageError) return ((set.status = 503), { message: "Penyimpanan file sedang tidak bisa dipakai. Coba lagi, atau hubungi admin." });
  // Elysia's own errors would echo the request back.
  if (code === "NOT_FOUND") return ((set.status = 404), { message: "Alamat tidak ditemukan" });
  if (code === "VALIDATION") return ((set.status = 422), { message: "Data yang dikirim tidak valid" });
  if (code === "PARSE") return ((set.status = 400), { message: "Data yang dikirim tidak bisa dibaca" });
  const raised = raisedMessage(error);
  if (raised) return ((set.status = 400), { message: raised });
  if (isRlsViolation(error)) return ((set.status = 403), { message: "Data ini milik unit lain" });
  if (isInvalidInput(error)) return ((set.status = 400), { message: "Data yang dikirim tidak valid" });

  const ref = randomUUID().slice(0, 8);
  console.error(`[api] ${ref} ${request.method} ${new URL(request.url).pathname}: ${describeForLog(error)}`);
  return ((set.status = 500), { message: `Terjadi kesalahan di server. Coba lagi, atau hubungi admin dengan kode ${ref}.` });
});
