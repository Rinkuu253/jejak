import { Elysia, t } from "elysia";
import { listKeys, revealKey } from "../../application/bitlocker";
import { unitOfWork as uow } from "../../infrastructure/repositories";
import { authPlugin, me, requires } from "./auth-plugin";

const str = t.Optional(t.String());

export const bitlockerRoutes = new Elysia({ prefix: "/bitlocker" })
  .use(authPlugin)
  .get(
    "/",
    ({ session, query }) =>
      listKeys({ uow }, me(session), {
        unitId: query.unitId,
        q: query.q?.trim() || undefined,
        page: Math.max(1, Number(query.page) || 1),
        pageSize: Math.min(100, Math.max(1, Number(query.pageSize) || 10)),
      }),
    { beforeHandle: requires("bitlocker.view"), query: t.Object({ unitId: str, q: str, page: str, pageSize: str }) },
  )
  .get(
    "/:id/key",
    ({ session, params, set }) => {
      set.headers["cache-control"] = "no-store";
      return revealKey({ uow }, me(session), params.id);
    },
    { beforeHandle: requires("bitlocker.view"), params: t.Object({ id: t.String({ format: "uuid" }) }) },
  );
