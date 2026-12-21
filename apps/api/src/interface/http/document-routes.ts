import { Elysia, t } from "elysia";
import * as docs from "../../application/documents";
import { env } from "../../config/env";
import { DOCUMENT_STATUSES, type DocumentStatus } from "../../domain/values";
import { unitOfWork as uow } from "../../infrastructure/repositories";
import { s3Storage } from "../../infrastructure/storage/s3";
import { authPlugin, me, requires } from "./auth-plugin";

const deps = { uow, storage: s3Storage, maxUploadBytes: env.maxUploadBytes, appEnv: env.appEnv };
const str = t.Optional(t.String());
const files = (v: unknown): File[] => ([] as unknown[]).concat(v ?? []).filter((f): f is File => f instanceof File && f.size > 0);

export const documentRoutes = new Elysia({ prefix: "/documents" })
  .use(authPlugin)
  .get(
    "/",
    ({ session, query }) =>
      docs.listDocuments({ uow }, me(session), {
        unitId: query.unitId,
        status: DOCUMENT_STATUSES.includes(query.status as DocumentStatus) ? (query.status as DocumentStatus) : undefined,
        q: query.q?.trim() || undefined,
        typeKey: query.type || undefined,
        page: Math.max(1, Number(query.page) || 1),
        pageSize: Math.min(100, Math.max(1, Number(query.pageSize) || 10)),
      }),
    { beforeHandle: requires("docs.view"), query: t.Object({ unitId: str, status: str, q: str, type: str, page: str, pageSize: str }) },
  )
  .get("/types", ({ session }) => docs.documentTypes({ uow }, me(session)), { beforeHandle: requires("docs.view") })
  .get("/rules", ({ session }) => docs.documentRules({ uow }, me(session)), { beforeHandle: requires("docs.view") })
  .get("/:id", ({ session, params }) => docs.getDocument({ uow }, me(session), params.id), {
    beforeHandle: requires("docs.view"),
    params: t.Object({ id: t.String({ format: "uuid" }) }),
  })
  .patch(
    "/rules/:eventType",
    async ({ session, params, body }) => (await docs.setRuleRequired({ uow }, me(session), params.eventType, body.required), { ok: true }),
    { beforeHandle: requires("docs.update"), body: t.Object({ required: t.Boolean() }) },
  )
  .post(
    "/archive",
    ({ session, body }) => docs.uploadArchive(deps, me(session), files(body.files), body.dryRun !== "false"),
    { beforeHandle: requires("docs.create"), type: "multipart/form-data", body: t.Object({ files: t.Any(), dryRun: str }) },
  )
  .post(
    "/:id/scans",
    ({ session, params, body }) => docs.uploadScans(deps, me(session), params.id, files(body.files)),
    {
      beforeHandle: requires("docs.create"),
      type: "multipart/form-data",
      params: t.Object({ id: t.String({ format: "uuid" }) }),
      body: t.Object({ files: t.Any() }),
    },
  )
  .get(
    "/:id/pdf",
    async ({ session, params, set }) => {
      const { buffer, fileName } = await docs.getDocumentPdf(deps, me(session), params.id);
      set.headers["content-type"] = "application/pdf";
      set.headers["content-disposition"] = `inline; filename="${encodeURIComponent(fileName)}"`;
      return new Response(Buffer.from(buffer));
    },
    {
      beforeHandle: requires("docs.view"),
      params: t.Object({ id: t.String({ format: "uuid" }) }),
    },
  );
