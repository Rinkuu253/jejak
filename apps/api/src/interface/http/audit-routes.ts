import { Elysia, t } from "elysia";
import * as audits from "../../application/audits";
import { unitOfWork as uow } from "../../infrastructure/repositories";
import { authPlugin, me, requires } from "./auth-plugin";

const deps = { uow };
const str = t.Optional(t.String());
const id = { params: t.Object({ id: t.String({ format: "uuid" }) }) };

export const auditRoutes = new Elysia({ prefix: "/audits" })
  .use(authPlugin)
  .get("/", ({ session, query }) => audits.listAudits(deps, me(session), query.unitId), { beforeHandle: requires("assets.view"), query: t.Object({ unitId: str }) })
  // Declared before "/:id" so "candidates" isn't read as an audit id.
  .get("/candidates", ({ session, query }) => audits.auditCandidates(deps, me(session), query.unitId), {
    beforeHandle: requires("assets.update"),
    query: t.Object({ unitId: str }),
  })
  .post("/", ({ session, body }) => audits.createAudit(deps, me(session), body), {
    beforeHandle: requires("assets.update"),
    body: t.Object({
      title: str,
      location: t.Optional(t.Union([t.String(), t.Null()])),
      assetIds: t.Optional(t.Array(t.String({ format: "uuid" }))),
      unitId: str,
    }),
  })
  .get("/:id", ({ session, params }) => audits.getAudit(deps, me(session), params.id), { beforeHandle: requires("assets.view"), ...id })
  .post("/:id/scan", ({ session, params, body }) => audits.markAsset(deps, me(session), params.id, body), {
    beforeHandle: requires("assets.update"),
    body: t.Object({ assetNumber: str, result: str, note: t.Optional(t.Union([t.String(), t.Null()])) }),
    ...id,
  })
  .post("/:id/finish", async ({ session, params }) => (await audits.setAuditFinished(deps, me(session), params.id, true), { ok: true }), {
    beforeHandle: requires("assets.update"),
    ...id,
  })
  .post("/:id/reopen", async ({ session, params }) => (await audits.setAuditFinished(deps, me(session), params.id, false), { ok: true }), {
    beforeHandle: requires("assets.update"),
    ...id,
  });
