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
      locked_until: Date | null;
    }>;
    return r
      ? {
          id: r.id,
          passwordHash: r.password_hash,
          isActive: r.is_active,
          unitActive: r.unit_active,
          allUnits: r.all_units,
          lockedUntil: r.locked_until ? new Date(r.locked_until) : null,
        }
      : null;
  },

  async recordAttempt(userId, ok) {
    await db.execute(sql`select login_attempt(${userId}::uuid, ${ok})`);
  },

  async findSession(userId) {
    const [r] = (await db.execute(sql`select * from find_session(${userId}::uuid)`)) as unknown as Rows<{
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
