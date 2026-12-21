import { Elysia, t } from "elysia";
import * as master from "../../application/master-data";
import { ACTIONS } from "../../domain/permissions";
import { unitOfWork } from "../../infrastructure/repositories";
import { hashPassword } from "../../infrastructure/security/password";
import { authPlugin, me, requires } from "./auth-plugin";

const deps: master.MasterDeps = { uow: unitOfWork, hashPassword };
const opt = t.Optional;
const idParam = { params: t.Object({ id: t.String({ format: "uuid" }) }) };

const userBody = t.Object({
  fullName: opt(t.String()),
  username: opt(t.String()),
  email: opt(t.String()),
  department: opt(t.String()),
  password: opt(t.String()),
  roleId: opt(t.String()),
  unitId: opt(t.String()),
  active: opt(t.Boolean()),
});
const roleBody = t.Object({
  name: opt(t.String()),
  description: opt(t.String()),
  allUnits: opt(t.Boolean()),
  permissions: opt(t.Array(t.String())),
});
const unitBody = t.Object({ name: opt(t.String()), code: opt(t.String()), note: opt(t.String()), active: opt(t.Boolean()) });

export const masterRoutes = new Elysia({ prefix: "/master" })
  .use(authPlugin)
  .get("/permission-catalog", async ({ session }) => ({ menus: await master.listMenus(deps, me(session)), actions: ACTIONS }), {
    beforeHandle: requires(),
  })

  // Roles a user manager may assign (no roles menu access needed). Unit-limited admins can't hand out all-unit roles.
  .get(
    "/role-options",
    async ({ session }) =>
      (await master.listRoles(deps, me(session)))
        .filter((r) => !(me(session).unitId && r.allUnits))
        .map(({ id, name, description, allUnits }) => ({ id, name, description, allUnits })),
    { beforeHandle: requires("users.view") },
  )

  // ----- users -----
  .get(
    "/users",
    ({ session, query }) =>
      master.listUsers(deps, me(session), {
        q: query.q?.trim() || undefined,
        roleId: query.roleId || undefined,
        unitId: query.unitId || undefined,
        status: query.status === "active" || query.status === "inactive" ? query.status : undefined,
        page: Math.max(1, Number(query.page) || 1),
        pageSize: Math.min(100, Math.max(1, Number(query.pageSize) || 10)),
      }),
    {
      beforeHandle: requires("users.view"),
      query: t.Object({ q: opt(t.String()), roleId: opt(t.String()), unitId: opt(t.String()), status: opt(t.String()), page: opt(t.String()), pageSize: opt(t.String()) }),
    },
  )
  .get("/users/:id", ({ session, params }) => master.getUser(deps, me(session), params.id), {
    beforeHandle: requires("users.view"),
    ...idParam,
  })
  .post("/users", async ({ session, body }) => ({ id: await master.createUser(deps, me(session), body) }), {
    beforeHandle: requires("users.create"),
    body: userBody,
  })
  .patch("/users/:id", async ({ session, params, body }) => (await master.updateUser(deps, me(session), params.id, body), { ok: true }), {
    beforeHandle: requires("users.update"),
    body: userBody,
    ...idParam,
  })
  .post("/users/:id/reset-password", ({ session, params }) => master.resetPassword(deps, me(session), params.id), {
    beforeHandle: requires("users.update"),
    ...idParam,
  })
  .delete("/users/:id", async ({ session, params }) => (await master.deleteUser(deps, me(session), params.id), { ok: true }), {
    beforeHandle: requires("users.delete"),
    ...idParam,
  })

  // ----- roles -----
  .get("/roles", ({ session }) => master.listRoles(deps, me(session)), { beforeHandle: requires("roles.view") })
  .post("/roles", async ({ session, body }) => ({ id: await master.createRole(deps, me(session), body) }), {
    beforeHandle: requires("roles.create"),
    body: roleBody,
  })
  .patch("/roles/:id", async ({ session, params, body }) => (await master.updateRole(deps, me(session), params.id, body), { ok: true }), {
    beforeHandle: requires("roles.update"),
    body: roleBody,
    ...idParam,
  })
  .delete("/roles/:id", async ({ session, params }) => (await master.deleteRole(deps, me(session), params.id), { ok: true }), {
    beforeHandle: requires("roles.delete"),
    ...idParam,
  })

  // ----- units -----
  .get("/units", ({ session }) => master.listUnits(deps, me(session)), { beforeHandle: requires("units.view") })
  .post("/units", async ({ session, body }) => ({ id: await master.createUnit(deps, me(session), body) }), {
    beforeHandle: requires("units.create"),
    body: unitBody,
  })
  .patch("/units/:id", async ({ session, params, body }) => (await master.updateUnit(deps, me(session), params.id, body), { ok: true }), {
    beforeHandle: requires("units.update"),
    body: unitBody,
    ...idParam,
  })
  .delete("/units/:id", async ({ session, params }) => (await master.deleteUnit(deps, me(session), params.id), { ok: true }), {
    beforeHandle: requires("units.delete"),
    ...idParam,
  });
