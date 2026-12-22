import { Elysia, t } from "elysia";
import { knownKeys, listKeys, listKeyViews, revealKey } from "../../application/bitlocker";
import { unitOfWork as uow } from "../../infrastructure/repositories";
import { authPlugin, me, requires } from "./auth-plugin";

const str = t.Optional(t.String());
const query = t.Object({ unitId: str, q: str, page: str, pageSize: str });
const filter = (q: typeof query.static) => ({
  unitId: q.unitId,
  q: q.q?.trim() || undefined,
  page: Math.max(1, Number(q.page) || 1),
  pageSize: Math.min(100, Math.max(1, Number(q.pageSize) || 10)),
});

export const bitlockerRoutes = new Elysia({ prefix: "/bitlocker" })
  .use(authPlugin)
  .get("/", ({ session, query }) => listKeys({ uow }, me(session), filter(query)), { beforeHandle: requires("bitlocker.view"), query })
  .get("/views", ({ session, query }) => listKeyViews({ uow }, me(session), filter(query)), { beforeHandle: requires("bitlocker.view"), query })
  .post("/known", ({ session, body }) => knownKeys({ uow }, me(session), body.recoveryKeys), {
    beforeHandle: requires("pm.update"),
    body: t.Object({ recoveryKeys: t.Array(t.String({ pattern: "^\\d{6}(-\\d{6}){7}$" }), { maxItems: 500 }) }),
  })
  .get(
    "/:id/key",
    ({ session, params, set }) => {
      set.headers["cache-control"] = "no-store";
      return revealKey({ uow }, me(session), params.id);
    },
    { beforeHandle: requires("bitlocker.view"), params: t.Object({ id: t.String({ format: "uuid" }) }) },
  );
