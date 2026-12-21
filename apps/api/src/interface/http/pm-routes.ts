import { Elysia, t } from "elysia";
import * as pm from "../../application/maintenance";
import { SCHEDULE_TABS, type ScheduleTab } from "../../application/ports";
import { env } from "../../config/env";
import { DomainError } from "../../domain/asset";
import { unitOfWork as uow } from "../../infrastructure/repositories";
import { s3Storage } from "../../infrastructure/storage/s3";
import { authPlugin, me, requires } from "./auth-plugin";

const deps = { uow };
const fileDeps = { uow, storage: s3Storage, maxUploadBytes: env.maxUploadBytes, appEnv: env.appEnv };
const str = t.Optional(t.String());
const id = { params: t.Object({ id: t.String({ format: "uuid" }) }) };
const files = (v: unknown): File[] => ([] as unknown[]).concat(v ?? []).filter((f): f is File => f instanceof File && f.size > 0);
const findingBody = t.Object({ itemId: str, description: str, actionTaken: str, partReplaced: str, ticketNo: str, followUp: str });

export const pmRoutes = new Elysia({ prefix: "/pm" })
  .use(authPlugin)
  .get(
    "/schedules",
    ({ session, query }) =>
      pm.schedulesView(deps, me(session), {
        unitId: query.unitId,
        campaignId: query.campaignId,
        tab: SCHEDULE_TABS.includes(query.tab as ScheduleTab) ? (query.tab as ScheduleTab) : "week",
        q: query.q?.trim() || undefined,
        page: Math.max(1, Number(query.page) || 1),
        pageSize: Math.min(100, Math.max(1, Number(query.pageSize) || 10)),
      }),
    { beforeHandle: requires("pm.view"), query: t.Object({ unitId: str, campaignId: str, tab: str, q: str, page: str, pageSize: str }) },
  )
  .post(
    "/campaigns",
    ({ session, body }) => pm.createCampaign(deps, me(session), body),
    {
      beforeHandle: requires("pm.create"),
      body: t.Object({
        unitId: str,
        name: str,
        startDate: str,
        endDate: str,
        windowDays: t.Optional(t.Number()),
        maxRevisions: t.Optional(t.Number()),
        intervalMonths: t.Optional(t.Number()),
        perDay: t.Optional(t.Number()),
        holidays: t.Optional(t.Array(t.String())),
      }),
    },
  )
  .get("/schedules/:id", ({ session, params }) => pm.getSchedule(deps, me(session), params.id), { beforeHandle: requires("pm.view"), ...id })
  .patch("/schedules/:id/plan", async ({ session, params, body }) => (await pm.planSchedule(deps, me(session), params.id, body), { ok: true }), {
    beforeHandle: requires("pm.update"),
    body: t.Object({ date: str, time: str, agreedWith: str, agreedVia: str, requestedBy: str, reason: str, technicianId: str }),
    ...id,
  })
  .post("/schedules/:id/start", async ({ session, params }) => (await pm.startSchedule(deps, me(session), params.id), { ok: true }), {
    beforeHandle: requires("pm.update"),
    ...id,
  })
  .put(
    "/schedules/:id/results/:itemId",
    async ({ session, params, body }) => (await pm.setResult(deps, me(session), params.id, params.itemId, body), { ok: true }),
    {
      beforeHandle: requires("pm.update"),
      params: t.Object({ id: t.String({ format: "uuid" }), itemId: t.String({ format: "uuid" }) }),
      body: t.Object({ result: str, note: str, value: str }),
    },
  )
  .post(
    "/schedules/:id/report",
    async ({ session, params, body }) => {
      const file = body.file;
      if (!(file instanceof File) || file.size === 0) throw new DomainError("Pilih file hasil alat PM dulu");
      if (file.size > 5 * 1024 * 1024) throw new DomainError("File hasil alat terlalu besar");
      let raw: unknown;
      try {
        raw = JSON.parse(await file.text());
      } catch {
        throw new DomainError("File bukan JSON yang valid");
      }
      return pm.uploadReport(deps, me(session), params.id, raw);
    },
    { beforeHandle: requires("pm.update"), type: "multipart/form-data", body: t.Object({ file: t.Any() }), ...id },
  )
  .post("/schedules/:id/findings", async ({ session, params, body }) => ({ id: await pm.addFinding(deps, me(session), params.id, body) }), {
    beforeHandle: requires("pm.update"),
    body: findingBody,
    ...id,
  })
  .patch(
    "/schedules/:id/findings/:findingId",
    async ({ session, params, body }) => (await pm.updateFinding(deps, me(session), params.id, params.findingId, body), { ok: true }),
    { beforeHandle: requires("pm.update"), body: findingBody, params: t.Object({ id: t.String({ format: "uuid" }), findingId: t.String({ format: "uuid" }) }) },
  )
  .delete(
    "/schedules/:id/findings/:findingId",
    async ({ session, params }) => (await pm.deleteFinding(deps, me(session), params.id, params.findingId), { ok: true }),
    { beforeHandle: requires("pm.update"), params: t.Object({ id: t.String({ format: "uuid" }), findingId: t.String({ format: "uuid" }) }) },
  )
  .post(
    "/schedules/:id/photos",
    async ({ session, params, body }) => (await pm.addPhotos(fileDeps, me(session), params.id, body.stage === "after" ? "after" : "before", files(body.files)), { ok: true }),
    { beforeHandle: requires("pm.update"), type: "multipart/form-data", body: t.Object({ stage: str, files: t.Any() }), ...id },
  )
  .post("/schedules/:id/confirm", async ({ session, params, body }) => (await pm.confirmByUser(deps, me(session), params.id, body.name), { ok: true }), {
    beforeHandle: requires("pm.update"),
    body: t.Object({ name: str }),
    ...id,
  })
  .post("/schedules/:id/finish", ({ session, params, body }) => pm.finishSchedule(deps, me(session), params.id, body.overallCondition), {
    beforeHandle: requires("pm.update"),
    body: t.Object({ overallCondition: str }),
    ...id,
  })
  .post("/schedules/:id/feedback", async ({ session, params, body }) => (await pm.guideFeedback(deps, me(session), params.id, body), { ok: true }), {
    beforeHandle: requires("pm.view"),
    body: t.Object({ articleId: str, versionId: str, helpful: t.Optional(t.Boolean()) }),
    ...id,
  })
  .get(
    "/schedules/:id/pdf",
    async ({ session, params, set }) => {
      const { buffer, fileName } = await pm.getSchedulePdf(fileDeps, me(session), params.id);
      set.headers["content-type"] = "application/pdf";
      set.headers["content-disposition"] = `inline; filename="${encodeURIComponent(fileName)}"`;
      return new Response(Buffer.from(buffer));
    },
    { beforeHandle: requires("pm.view"), ...id },
  )
  .get("/templates", ({ session }) => pm.listTemplates(deps, me(session)), { beforeHandle: requires("pm.view") })
  .get("/templates/groups", ({ session }) => pm.listAssetGroups(deps, me(session)), { beforeHandle: requires("pm.view") })
  .get("/templates/:id", ({ session, params }) => pm.getTemplate(deps, me(session), params.id), {
    beforeHandle: requires("pm.view"),
    params: t.Object({ id: t.String({ format: "uuid" }) }),
  })
  .post(
    "/templates",
    async ({ session, body }) => ({ id: await pm.createTemplate(deps, me(session), body) }),
    {
      beforeHandle: requires("pm.create"),
      body: t.Object({
        name: t.String(),
        assetGroup: str,
        copyFromId: str,
      }),
    },
  )
  .patch(
    "/templates/:id",
    async ({ session, params, body }) => {
      await pm.updateTemplate(deps, me(session), params.id, body);
      return { ok: true };
    },
    {
      beforeHandle: requires("pm.update"),
      params: t.Object({ id: t.String({ format: "uuid" }) }),
      body: t.Object({
        name: str,
        assetGroup: str,
        isActive: t.Optional(t.Boolean()),
      }),
    },
  )
  .delete(
    "/templates/:id",
    ({ session, params }) => pm.deleteTemplate(deps, me(session), params.id),
    {
      beforeHandle: requires("pm.delete"),
      params: t.Object({ id: t.String({ format: "uuid" }) }),
    },
  )
  .post(
    "/templates/:id/items",
    async ({ session, params, body }) => ({ id: await pm.addTemplateItem(deps, me(session), params.id, body) }),
    {
      beforeHandle: requires("pm.update"),
      params: t.Object({ id: t.String({ format: "uuid" }) }),
      body: t.Object({
        itemGroup: str,
        label: t.String(),
        checkType: t.Optional(t.Union([t.Literal("auto"), t.Literal("manual")])),
        autoKey: t.Optional(t.Number()),
        sortOrder: t.Optional(t.Number()),
      }),
    },
  )
  .patch(
    "/templates/:id/items/:itemId",
    async ({ session, params, body }) => {
      await pm.updateTemplateItem(deps, me(session), params.id, params.itemId, body);
      return { ok: true };
    },
    {
      beforeHandle: requires("pm.update"),
      params: t.Object({ id: t.String({ format: "uuid" }), itemId: t.String({ format: "uuid" }) }),
      body: t.Object({
        itemGroup: str,
        label: str,
        checkType: t.Optional(t.Union([t.Literal("auto"), t.Literal("manual")])),
        autoKey: t.Optional(t.Number()),
        sortOrder: t.Optional(t.Number()),
        isActive: t.Optional(t.Boolean()),
      }),
    },
  )
  .delete(
    "/templates/:id/items/:itemId",
    async ({ session, params }) => {
      await pm.deleteTemplateItem(deps, me(session), params.id, params.itemId);
      return { ok: true };
    },
    {
      beforeHandle: requires("pm.update"),
      params: t.Object({ id: t.String({ format: "uuid" }), itemId: t.String({ format: "uuid" }) }),
    },
  )
  .post(
    "/templates/:id/reorder",
    async ({ session, params, body }) => {
      await pm.reorderTemplateItems(deps, me(session), params.id, body.itemIds);
      return { ok: true };
    },
    {
      beforeHandle: requires("pm.update"),
      params: t.Object({ id: t.String({ format: "uuid" }) }),
      body: t.Object({ itemIds: t.Array(t.String({ format: "uuid" })) }),
    },
  );
