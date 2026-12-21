import { Elysia } from "elysia";
import { AuthError, ForbiddenError, NotFoundError, StorageError } from "../../application/errors";
import { DomainError } from "../../domain/asset";
import { isRlsViolation, raisedMessage } from "../../infrastructure/db/errors";

/** Maps application and database errors to HTTP statuses for every route, including plugins. */
export const errorPlugin = new Elysia({ name: "errors" }).onError({ as: "global" }, ({ error, set }) => {
  if (error instanceof DomainError) return ((set.status = 400), { message: error.message });
  if (error instanceof AuthError) return ((set.status = 401), { message: error.message });
  if (error instanceof ForbiddenError) return ((set.status = 403), { message: error.message });
  if (error instanceof NotFoundError) return ((set.status = 404), { message: error.message });
  if (error instanceof StorageError) return ((set.status = 503), { message: "Penyimpanan file sedang tidak bisa dipakai. Coba lagi, atau hubungi admin." });
  const raised = raisedMessage(error);
  if (raised) return ((set.status = 400), { message: raised });
  if (isRlsViolation(error)) return ((set.status = 403), { message: "Data ini milik unit lain" });
});
