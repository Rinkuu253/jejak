import { Elysia, t } from "elysia";
import * as employees from "../../application/employees";
import type { EmployeeStatus } from "../../application/ports";
import { unitOfWork as uow } from "../../infrastructure/repositories";
import { authPlugin, me, requires } from "./auth-plugin";

const str = t.Optional(t.String());
const idParam = { params: t.Object({ id: t.String({ format: "uuid" }) }) };
const body = t.Object({ fullName: str, employeeNo: str, department: str, jobTitle: str, unitId: str, note: str, active: t.Optional(t.Boolean()) });
const STATUSES: readonly string[] = ["active", "inactive", "holding"] satisfies EmployeeStatus[];

export const employeeRoutes = new Elysia({ prefix: "/employees" })
  .use(authPlugin)
  .get(
    "/",
    ({ session, query }) =>
      employees.listEmployees({ uow }, me(session), {
        unitId: query.unitId,
        q: query.q?.trim() || undefined,
        status: STATUSES.includes(query.status ?? "") ? (query.status as EmployeeStatus) : undefined,
        department: query.department || undefined,
        page: Math.max(1, Number(query.page) || 1),
        pageSize: Math.min(100, Math.max(1, Number(query.pageSize) || 10)),
      }),
    { beforeHandle: requires("employees.view"), query: t.Object({ unitId: str, q: str, status: str, department: str, page: str, pageSize: str }) },
  )
  .get("/options", ({ session }) => employees.employeeOptions({ uow }, me(session)), { beforeHandle: requires("employees.view") })
  .get("/:id", ({ session, params }) => employees.getEmployee({ uow }, me(session), params.id), { beforeHandle: requires("employees.view"), ...idParam })
  .post("/", async ({ session, body }) => ({ id: await employees.createEmployee({ uow }, me(session), body) }), { beforeHandle: requires("employees.create"), body })
  .patch("/:id", async ({ session, params, body }) => (await employees.updateEmployee({ uow }, me(session), params.id, body), { ok: true }), {
    beforeHandle: requires("employees.update"),
    body,
    ...idParam,
  })
  // Deletes the duplicate, so it asks for the delete permission.
  .post("/:id/merge", async ({ session, params, body }) => (await employees.mergeEmployee({ uow }, me(session), params.id, body.intoId), { ok: true }), {
    beforeHandle: requires("employees.delete"),
    body: t.Object({ intoId: t.String({ format: "uuid" }) }),
    ...idParam,
  })
  .delete("/:id", async ({ session, params }) => (await employees.deleteEmployee({ uow }, me(session), params.id), { ok: true }), {
    beforeHandle: requires("employees.delete"),
    ...idParam,
  });
