import { sql } from "drizzle-orm";
import type { AuthGateway } from "../../application/ports";
import { db } from "../db/client";

type Rows<T> = T[];

/** Login and session lookups go through SECURITY DEFINER functions: the unit isn't known yet, so RLS can't scope them. */
export const authGateway: AuthGateway = {
  async findLogin(login) {
    const [r] = (await db.execute(sql`select * from find_login(${login})`)) as unknown as Rows<{
      id: string;
      password_hash: string;
      is_active: boolean;
      unit_active: boolean;
      all_units: boolean;
    }>;
    return r
      ? {
          id: r.id,
          passwordHash: r.password_hash,
          isActive: r.is_active,
          unitActive: r.unit_active,
          allUnits: r.all_units,
        }
      : null;
  },

  async beginAttempt(account, ip) {
    const [r] = (await db.execute(sql`select login_begin(${account}, ${ip}::text) as wait`)) as unknown as Rows<{ wait: number }>;
    return r.wait;
  },

  async attemptSucceeded(userId, ip) {
    const [r] = (await db.execute(sql`select login_succeeded(${userId}::uuid, ${ip}::text) as version`)) as unknown as Rows<{ version: number }>;
    return r.version;
  },

  async revokeToken(id, expiresAt) {
    await db.execute(sql`select revoke_token(${id}::uuid, ${expiresAt.toISOString()}::timestamptz)`);
  },

  async findSession({ userId, version, id }) {
    const [r] = (await db.execute(sql`select * from find_session(${userId}::uuid, ${version}::int, ${id}::uuid)`)) as unknown as Rows<{
      id: string;
      unit_id: string;
      role_id: string;
      role_name: string;
      all_units: boolean;
      full_name: string;
      username: string;
      permissions: string[];
    }>;
    if (!r) return null;
    return {
      userId: r.id,
      name: r.full_name,
      username: r.username,
      roleId: r.role_id,
      roleName: r.role_name,
      permissions: r.permissions,
      homeUnitId: r.unit_id,
      allUnits: r.all_units,
      unitId: r.all_units ? null : r.unit_id,
    };
  },
};
