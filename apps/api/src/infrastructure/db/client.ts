import { sql as q } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "../../config/env";
import * as schema from "./schema";
import { sslFor } from "./ssl";

/**
 * Same server and database as DATABASE_URL, but logged in as the RLS-bound app role.
 * A pooler login such as Supabase's `user.projectref` keeps its `.projectref` tenant suffix.
 */
export const appDatabaseUrl = (() => {
  const u = new URL(env.databaseUrl);
  const tenant = u.hostname.endsWith(".pooler.supabase.com") ? (decodeURIComponent(u.username).match(/\.[^.]+$/)?.[0] ?? "") : "";
  u.username = encodeURIComponent(env.appDbUser + tenant);
  u.password = encodeURIComponent(env.appDbPassword);
  return u.toString();
})();

const client = postgres(appDatabaseUrl, {
  ...sslFor(appDatabaseUrl),
  max: env.db.poolMax,
  // A transaction pooler (e.g. Supabase port 6543) does not support prepared statements.
  prepare: env.db.prepare,
  // Serverless: close idle connections (seconds) so they don't pile up at the pooler. 0 = never.
  idle_timeout: env.db.idleTimeout || undefined,
  connect_timeout: env.db.connectTimeout,
  onnotice: () => {},
});
export const db = drizzle(client, { schema });
export type Db = typeof db;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export interface Scope {
  userId: string;
  /** The user's own unit; RLS limits rows to it unless allUnits. */
  unitId: string;
  allUnits: boolean;
}

/** Runs `work` in one transaction with the RLS settings applied (SET LOCAL, safe with a pool). */
export function inScope<T>(scope: Scope, work: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(
      q`select set_config('app.unit_id', ${scope.unitId}, true),
               set_config('app.all_units', ${scope.allUnits ? "true" : "false"}, true),
               set_config('app.user_id', ${scope.userId}, true)`,
    );
    return work(tx);
  });
}
