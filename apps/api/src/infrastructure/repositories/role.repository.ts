import { asc, eq, sql } from "drizzle-orm";
import type { Menu, RoleInputData, RoleRecord, RoleRepository } from "../../application/ports";
import type { Action } from "../../domain/values";
import type { Tx } from "../db/client";
import { guarded } from "../db/errors";
import { menus, rolePermissions, roles } from "../db/schema";

const FLAG: Record<Action, "canView" | "canCreate" | "canUpdate" | "canDelete" | "canExport"> = {
  view: "canView",
  create: "canCreate",
  update: "canUpdate",
  delete: "canDelete",
  export: "canExport",
};

/** One role_permissions row per menu, flags taken from "menu.action" strings. */
export function permissionRows(roleId: string, perms: readonly string[], menuRows: readonly { id: string; key: string }[]) {
  const has = new Set(perms);
  return menuRows.map((m) => ({
    roleId,
    menuId: m.id,
    canView: has.has(`${m.key}.view`),
    canCreate: has.has(`${m.key}.create`),
    canUpdate: has.has(`${m.key}.update`),
    canDelete: has.has(`${m.key}.delete`),
    canExport: has.has(`${m.key}.export`),
  }));
}

export const roleRepository = (tx: Tx): RoleRepository => {
  const menuList = async (): Promise<Menu[]> =>
    (await tx.select().from(menus).orderBy(asc(menus.sortOrder))).map((m) => ({
      id: m.id,
      key: m.key,
      label: m.label,
      group: m.groupLabel,
      sortOrder: m.sortOrder,
      actions: m.actions as Action[],
    }));

  const writePermissions = async (roleId: string, perms: string[]) => {
    await tx.delete(rolePermissions).where(eq(rolePermissions.roleId, roleId));
    const rows = permissionRows(roleId, perms, await menuList());
    if (rows.length) await tx.insert(rolePermissions).values(rows);
  };

  const list = async (where?: string): Promise<RoleRecord[]> => {
    const rows = await tx
      .select({
        id: roles.id,
        name: roles.name,
        description: roles.description,
        allUnits: roles.allUnits,
        isSystem: roles.isSystem,
        userCount: sql<number>`(select count(*)::int from users u where u.role_id = "roles"."id")`,
      })
      .from(roles)
      .where(where ? eq(roles.id, where) : undefined)
      .orderBy(asc(roles.name));
    const perms = await tx
      .select({ roleId: rolePermissions.roleId, key: menus.key, actions: menus.actions, p: rolePermissions })
      .from(rolePermissions)
      .innerJoin(menus, eq(menus.id, rolePermissions.menuId));
    return rows.map((r) => ({
      ...r,
      permissions: perms
        .filter((p) => p.roleId === r.id)
        .flatMap((p) => (p.actions as Action[]).filter((a) => p.p[FLAG[a]]).map((a) => `${p.key}.${a}`)),
    }));
  };

  return {
    menus: menuList,
    list: () => list(),
    get: async (id) => (await list(id))[0] ?? null,
    async create(r: RoleInputData) {
      const [row] = await guarded(
        () =>
          tx
            .insert(roles)
            .values({ name: r.name, description: r.description, allUnits: r.allUnits })
            .returning({ id: roles.id }),
        { unique: "Nama role sudah dipakai" },
      );
      await writePermissions(row.id, r.permissions);
      return row.id;
    },
    async update(id, r) {
      await guarded(
        () =>
          tx
            .update(roles)
            .set({ name: r.name, description: r.description, allUnits: r.allUnits, updatedAt: new Date() })
            .where(eq(roles.id, id)),
        { unique: "Nama role sudah dipakai" },
      );
      await writePermissions(id, r.permissions);
    },
    async remove(id) {
      await guarded(() => tx.delete(roles).where(eq(roles.id, id)), { reference: "Role masih dipakai" });
    },
  };
};
