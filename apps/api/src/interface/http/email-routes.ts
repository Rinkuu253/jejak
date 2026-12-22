import { Elysia, t } from "elysia";
import * as emails from "../../application/emails";
import { employeeOptions } from "../../application/employees";
import { unitOfWork as uow } from "../../infrastructure/repositories";
import { authPlugin, me, requires } from "./auth-plugin";

const str = t.Optional(t.String());
const idParam = { params: t.Object({ id: t.String({ format: "uuid" }) }) };
const body = t.Object({
  address: str,
  kind: str,
  unitId: str,
  employeeId: t.Optional(t.Union([t.String({ format: "uuid" }), t.Literal("")])),
  picName: str,
  picDepartment: str,
  note: str,
  active: t.Optional(t.Boolean()),
});

export const emailRoutes = new Elysia({ prefix: "/emails" })
  .use(authPlugin)
  .get(
    "/",
    ({ session, query }) =>
      emails.listEmails({ uow }, me(session), {
        unitId: query.unitId,
        q: query.q?.trim() || undefined,
        active: query.status === "active" ? true : query.status === "inactive" ? false : undefined,
        kind: query.kind === "personal" || query.kind === "shared" ? query.kind : undefined,
        department: query.department || undefined,
        page: Math.max(1, Number(query.page) || 1),
        pageSize: Math.min(100, Math.max(1, Number(query.pageSize) || 10)),
      }),
    { beforeHandle: requires("email.view"), query: t.Object({ unitId: str, q: str, status: str, kind: str, department: str, page: str, pageSize: str }) },
  )
  // Employees and departments to suggest in the form; someone who can only look doesn't get the employee list.
  .get("/options", ({ session }) => {
    const s = me(session);
    return s.permissions.includes("email.create") || s.permissions.includes("email.update") ? employeeOptions({ uow }, s) : { departments: [], jobTitles: [], employees: [] };
  }, { beforeHandle: requires("email.view") })
  .get("/:id", ({ session, params }) => emails.getEmail({ uow }, me(session), params.id), { beforeHandle: requires("email.view"), ...idParam })
  .post("/", async ({ session, body }) => ({ id: await emails.createEmail({ uow }, me(session), body) }), { beforeHandle: requires("email.create"), body })
  .patch("/:id", async ({ session, params, body }) => (await emails.updateEmail({ uow }, me(session), params.id, body), { ok: true }), {
    beforeHandle: requires("email.update"),
    body,
    ...idParam,
  })
  .delete("/:id", async ({ session, params }) => (await emails.deleteEmail({ uow }, me(session), params.id), { ok: true }), {
    beforeHandle: requires("email.delete"),
    ...idParam,
  });
