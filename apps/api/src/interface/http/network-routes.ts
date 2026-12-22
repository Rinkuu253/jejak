import { Elysia, t } from "elysia";
import * as network from "../../application/network";
import { unitOfWork as uow } from "../../infrastructure/repositories";
import { authPlugin, me, requires } from "./auth-plugin";

const str = t.Optional(t.String());
const idParam = { params: t.Object({ id: t.String({ format: "uuid" }) }) };
const body = t.Object({ mac: str, host: str, unitId: str, adapter: str, ip: str, note: str });

export const networkRoutes = new Elysia({ prefix: "/network" })
  .use(authPlugin)
  .get(
    "/",
    ({ session, query }) =>
      network.listMacs({ uow }, me(session), {
        unitId: query.unitId,
        q: query.q?.trim() || undefined,
        page: Math.max(1, Number(query.page) || 1),
        pageSize: Math.min(100, Math.max(1, Number(query.pageSize) || 10)),
      }),
    { beforeHandle: requires("network.view"), query: t.Object({ unitId: str, q: str, page: str, pageSize: str }) },
  )
  // Hostnames to suggest in the form.
  .get("/hosts", ({ session }) => network.listHosts({ uow }, me(session)), { beforeHandle: requires("network.view") })
  .get("/:id", ({ session, params }) => network.getMac({ uow }, me(session), params.id), { beforeHandle: requires("network.view"), ...idParam })
  .post("/", async ({ session, body }) => ({ id: await network.createMac({ uow }, me(session), body) }), { beforeHandle: requires("network.create"), body })
  .patch("/:id", async ({ session, params, body }) => (await network.updateMac({ uow }, me(session), params.id, body), { ok: true }), {
    beforeHandle: requires("network.update"),
    body,
    ...idParam,
  })
  .delete("/:id", async ({ session, params }) => (await network.deleteMac({ uow }, me(session), params.id), { ok: true }), {
    beforeHandle: requires("network.delete"),
    ...idParam,
  });
