import { sql as q } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "../../config/env";
import * as schema from "./schema";

/** Same server and database as DATABASE_URL, but logged in as the RLS-bound app role. */
export const appDatabaseUrl = (() => {
  const u = new URL(env.databaseUrl);
  u.username = env.appDbUser;
  u.password = env.appDbPassword;
  return u.toString();
})();

const client = postgres(appDatabaseUrl, { max: 10, onnotice: () => {} });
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
