import { Elysia, t } from "elysia";
import * as licenses from "../../application/licenses";
import type { LicenseState } from "../../application/ports";
import { unitOfWork as uow } from "../../infrastructure/repositories";
import { authPlugin, me, requires } from "./auth-plugin";

const str = t.Optional(t.String());
const uuid = t.String({ format: "uuid" });
const idParam = { params: t.Object({ id: uuid }) };
const body = t.Object({ name: str, vendor: str, target: str, unitId: str, seats: t.Optional(t.Number()), startDate: str, expiresAt: str, contractNo: str, note: str });
const STATES: readonly string[] = ["expired", "expiring", "over", "available", "release"] satisfies LicenseState[];

export const licenseRoutes = new Elysia({ prefix: "/licenses" })
  .use(authPlugin)
  .get(
    "/",
    ({ session, query }) =>
      licenses.listLicenses({ uow }, me(session), {
        unitId: query.unitId,
        q: query.q?.trim() || undefined,
        category: query.category === "software" || query.category === "email" ? query.category : undefined,
        state: STATES.includes(query.state ?? "") ? (query.state as LicenseState) : undefined,
        page: Math.max(1, Number(query.page) || 1),
        pageSize: Math.min(100, Math.max(1, Number(query.pageSize) || 10)),
      }),
    { beforeHandle: requires("licenses.view"), query: t.Object({ unitId: str, q: str, category: str, state: str, page: str, pageSize: str }) },
  )
  .get("/vendors", ({ session }) => licenses.licenseVendors({ uow }, me(session)), { beforeHandle: requires("licenses.view") })
  .get("/:id", ({ session, params }) => licenses.getLicense({ uow }, me(session), params.id), { beforeHandle: requires("licenses.view"), ...idParam })
  .get("/:id/options", ({ session, params }) => licenses.licenseOptions({ uow }, me(session), params.id), { beforeHandle: requires("licenses.update"), ...idParam })
  .post("/", async ({ session, body }) => ({ id: await licenses.createLicense({ uow }, me(session), body) }), { beforeHandle: requires("licenses.create"), body })
  .patch("/:id", async ({ session, params, body }) => (await licenses.updateLicense({ uow }, me(session), params.id, body), { ok: true }), {
    beforeHandle: requires("licenses.update"),
    body,
    ...idParam,
  })
  .delete("/:id", async ({ session, params }) => (await licenses.deleteLicense({ uow }, me(session), params.id), { ok: true }), {
    beforeHandle: requires("licenses.delete"),
    ...idParam,
  })
  .post("/:id/assignments", async ({ session, params, body }) => (await licenses.assignLicense({ uow }, me(session), params.id, body), { ok: true }), {
    beforeHandle: requires("licenses.update"),
    body: t.Object({ assetId: t.Optional(uuid), emailId: t.Optional(uuid), employeeId: t.Optional(uuid), picName: str, picDepartment: str }),
    ...idParam,
  })
  .delete("/:id/assignments/:assignmentId", async ({ session, params }) => (await licenses.releaseLicense({ uow }, me(session), params.id, params.assignmentId), { ok: true }), {
    beforeHandle: requires("licenses.update"),
    params: t.Object({ id: uuid, assignmentId: uuid }),
  });
