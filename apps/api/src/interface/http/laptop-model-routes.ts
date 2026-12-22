import { Elysia, t } from "elysia";
import * as models from "../../application/laptop-models";
import { unitOfWork as uow } from "../../infrastructure/repositories";
import { authPlugin, me, requires } from "./auth-plugin";

const str = t.Optional(t.String());
const idParam = { params: t.Object({ id: t.String({ format: "uuid" }) }) };
const body = t.Object({ brand: str, name: str, note: str });

export const laptopModelRoutes = new Elysia({ prefix: "/laptop-models" })
  .use(authPlugin)
  .get("/", ({ session, query }) => models.listModels({ uow }, me(session), { unitId: query.unitId, q: query.q?.trim() || undefined }), {
    beforeHandle: requires("models.view"),
    query: t.Object({ unitId: str, q: str }),
  })
  .get("/:id", ({ session, params }) => models.getModel({ uow }, me(session), params.id), { beforeHandle: requires("models.view"), ...idParam })
  .post("/", async ({ session, body }) => ({ id: await models.createModel({ uow }, me(session), body) }), { beforeHandle: requires("models.create"), body })
  .patch("/:id", async ({ session, params, body }) => (await models.updateModel({ uow }, me(session), params.id, body), { ok: true }), {
    beforeHandle: requires("models.update"),
    body,
    ...idParam,
  })
  .post("/:id/merge", async ({ session, params, body }) => (await models.mergeModel({ uow }, me(session), params.id, body.intoId), { ok: true }), {
    beforeHandle: requires("models.delete"),
    body: t.Object({ intoId: t.String({ format: "uuid" }) }),
    ...idParam,
  })
  .delete("/:id", async ({ session, params }) => (await models.deleteModel({ uow }, me(session), params.id), { ok: true }), {
    beforeHandle: requires("models.delete"),
    ...idParam,
  });
