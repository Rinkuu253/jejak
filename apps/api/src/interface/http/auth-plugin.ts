import { Elysia } from "elysia";
import type { Session } from "../../application/ports";
import type { Permission } from "../../domain/permissions";
import { authGateway } from "../../infrastructure/repositories/auth.gateway";
import { verifyToken } from "../../infrastructure/security/token";

/** Adds `session` (or null) to every handler. Read fresh each request so role edits, deactivation and ended sessions apply at once. */
export const authPlugin = new Elysia({ name: "auth" }).derive({ as: "global" }, async ({ headers }) => {
  const header = headers.authorization ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  const claims = token ? await verifyToken(token) : null;
  const session: Session | null = claims ? await authGateway.findSession(claims) : null;
  return { session, claims };
});

/** beforeHandle guard: 401 when signed out, 403 when the role lacks the permission. */
export const requires =
  (permission?: Permission) =>
  ({ session, status }: { session: Session | null; status: (code: number, body: unknown) => unknown }) => {
    if (!session) return status(401, { message: "Belum masuk" });
    if (permission && !session.permissions.includes(permission)) {
      return status(403, { message: "Kamu tidak punya akses untuk ini" });
    }
  };

export const me = (s: Session | null) => s as Session;
