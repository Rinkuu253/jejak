import { createHash, createHmac, pbkdf2Sync, randomBytes } from "node:crypto";
import { count, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { env } from "../../config/env";
import { DOCUMENT_RULES, DOCUMENT_TYPES } from "../../domain/documents";
import { DEFAULT_CHECKLIST } from "../../domain/maintenance";
import { DEFAULT_ROLES, MENUS } from "../../domain/permissions";
import { hashPassword } from "../security/password";
import { openRecoveryKey, recoveryKeyHash, sealRecoveryKey, SEALED_PREFIX } from "../security/recovery-key";
import { demoAssets, demoDeviceInfo, demoPeople } from "./demo-data";
import * as s from "./schema";
import { sslFor } from "./ssl";
import { permissionRows } from "../repositories/role.repository";

type OwnerDb = ReturnType<typeof drizzle<typeof s>>;

const literal = (v: string) => `'${v.replace(/'/g, "''")}'`;

/** Startup, as the owner login: migrate, (re)create the app role, upsert reference data, seed the first admin. */
export async function bootstrap() {
  const owner = postgres(env.databaseUrl, { ...sslFor(env.databaseUrl), max: 1, onnotice: () => {} });
  const odb = drizzle(owner, { schema: s });
  try {
    // Two deployments building at once must not migrate the same database side by side.
    await owner`select pg_advisory_lock(hashtext('jejak:bootstrap'))`;
    await migrate(odb, { migrationsFolder: "./drizzle" });
    await sealRecoveryKeys(owner);
    await ensureAppRole(owner);
    await closeSupabaseDataApi(owner);
    await upsertReferenceData(odb);
    await seedFirstRun(odb);
  } finally {
    await owner.end();
  }
}

/**
 * Encrypts recovery keys stored before migration 0011, then has Postgres check that none is left readable. Stops the
 * deploy when BITLOCKER_SECRET is not the one the stored keys were encrypted with.
 */
async function sealRecoveryKeys(owner: postgres.Sql) {
  await owner.begin(async (tx) => {
    const [{ foreign }] = await tx<{ foreign: number }[]>`
      select count(*)::int as foreign from bitlocker_keys where recovery_key like 'v1.%' and not starts_with(recovery_key, ${SEALED_PREFIX})`;
    if (foreign > 0) {
      throw new Error(`BITLOCKER_SECRET does not match ${foreign} stored BitLocker recovery key(s). Put back the previous value; with this one they can't be read.`);
    }
    const plain = await tx<{ id: string; assetId: string; key: string }[]>`
      select id, asset_id as "assetId", recovery_key as key from bitlocker_keys where recovery_key not like 'v1.%' for update`;
    for (const r of plain) {
      const [stored] = await tx<{ key: string }[]>`
        update bitlocker_keys set recovery_key = ${sealRecoveryKey(r.assetId, r.key)}, recovery_key_hash = ${recoveryKeyHash(r.key)}
        where id = ${r.id} returning recovery_key as key`;
      // The readable copy is gone after this commit, so what was stored must open again first.
      if (openRecoveryKey(r.assetId, stored.key) !== r.key) throw new Error("An encrypted recovery key did not read back; nothing was changed.");
    }
    if (plain.length) console.log(`[bootstrap] encrypted ${plain.length} BitLocker recovery key(s), all read back correctly`);
    await tx`alter table bitlocker_keys validate constraint bitlocker_keys_sealed_check`;
  });
}

/** SCRAM-SHA-256 verifier (RFC 5802/7677, Postgres format) with a salt derived from the password, so it is stable. */
function scramVerifier(password: string, iterations = 4096) {
  const salt = createHmac("sha256", password).update("jejak:scram-salt").digest().subarray(0, 16);
  const salted = pbkdf2Sync(password.normalize("NFKC"), salt, iterations, 32, "sha256");
  const hmac = (key: Buffer, text: string) => createHmac("sha256", key).update(text).digest();
  const storedKey = createHash("sha256").update(hmac(salted, "Client Key")).digest();
  const serverKey = hmac(salted, "Server Key");
  return `SCRAM-SHA-256$${iterations}:${salt.toString("base64")}$${storedKey.toString("base64")}:${serverKey.toString("base64")}`;
}

async function ensureAppRole(owner: postgres.Sql) {
  const role = env.appDbUser; // validated as a plain identifier in config
  const [{ db }] = await owner<{ db: string }[]>`select current_database() as db`;
  const [found] = await owner<{ elevated: boolean }[]>`
    select rolsuper or rolbypassrls or rolcreaterole or rolcreatedb as elevated from pg_roles where rolname = ${role}`;
  const exists = !!found;
  try {
    // Postgres 16+ lets only a superuser touch SUPERUSER/BYPASSRLS on ALTER, even to turn them off, so an existing role
    // just gets its login and password refreshed; the attribute check above and below keeps it unprivileged.
    // The password is sent as a fixed SCRAM verifier, so re-running this leaves it byte-identical: a pooler that caches
    // it (Supabase Supavisor) would otherwise refuse the app login for a while after every deploy.
    const password = literal(scramVerifier(env.appDbPassword));
    await owner.unsafe(
      exists
        ? `ALTER ROLE ${role} LOGIN PASSWORD ${password}`
        : `CREATE ROLE ${role} LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE PASSWORD ${password}`,
    );
  } catch (e) {
    throw new Error(
      `Could not ${exists ? "update" : "create"} the database role "${role}". The DATABASE_URL login needs CREATEROLE ` +
        `(or create the role yourself: CREATE ROLE ${role} LOGIN NOBYPASSRLS PASSWORD '...'). Cause: ${(e as Error).message}`,
    );
  }
  if (found?.elevated) {
    throw new Error(`The database role "${role}" has SUPERUSER, BYPASSRLS, CREATEROLE or CREATEDB; row level security needs it plain. Remove those first.`);
  }
  await owner.unsafe(`
    GRANT CONNECT ON DATABASE "${db.replace(/"/g, '""')}" TO ${role};
    GRANT USAGE ON SCHEMA public TO ${role};
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${role};
    GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${role};
    GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO ${role};
    -- History is append-only: the app may only flip asset_events.doc_status.
    REVOKE UPDATE, DELETE, TRUNCATE ON asset_events, kb_versions, bitlocker_key_views FROM ${role};
    GRANT UPDATE (doc_status) ON asset_events TO ${role};
  `);
}

/**
 * On Supabase, the anon and authenticated roles back the public Data API (PostgREST). Jejak never uses it, so they
 * get nothing in this schema: functions are executable by PUBLIC by default, which would let anyone with the
 * project's anon key call them (e.g. next_doc_number). Elsewhere these roles don't exist and this does nothing.
 */
async function closeSupabaseDataApi(owner: postgres.Sql) {
  const roles = (await owner<{ rolname: string }[]>`select rolname from pg_roles where rolname in ('anon', 'authenticated')`).map((r) => r.rolname);
  if (roles.length === 0) return;
  const list = roles.join(", ");
  await owner.unsafe(`
    REVOKE ALL ON ALL TABLES IN SCHEMA public FROM ${list};
    REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM ${list};
    REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, ${list};
    ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
    GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO ${env.appDbUser};
  `);
}

async function upsertReferenceData(odb: OwnerDb) {
  for (const m of MENUS) {
    const row = { key: m.key, label: m.label, groupLabel: m.group, sortOrder: m.sortOrder, actions: [...m.actions] };
    await odb.insert(s.menus).values(row).onConflictDoUpdate({ target: s.menus.key, set: row });
  }
  for (const t of DOCUMENT_TYPES) {
    await odb.insert(s.documentTypes).values(t).onConflictDoUpdate({ target: s.documentTypes.key, set: t });
  }
  const types = await odb.select().from(s.documentTypes);
  for (const r of DOCUMENT_RULES) {
    const docTypeId = types.find((t) => t.key === r.docTypeKey)!.id;
    await odb
      .insert(s.documentRules)
      .values({ eventType: r.eventType, docTypeId, required: r.required })
      .onConflictDoNothing({ target: s.documentRules.eventType });
  }
  // A starter PM checklist, only when there is none yet (admins may edit or replace it).
  const [{ templates }] = await odb.select({ templates: count() }).from(s.pmChecklistTemplates);
  if (templates === 0) {
    const [tpl] = await odb.insert(s.pmChecklistTemplates).values({ name: DEFAULT_CHECKLIST.name }).returning();
    await odb.insert(s.pmChecklistItems).values(
      DEFAULT_CHECKLIST.items.map(([itemGroup, label, autoKey], i) => ({
        templateId: tpl.id,
        sortOrder: i + 1,
        itemGroup,
        label,
        checkType: autoKey ? "auto" : "manual",
        autoKey,
      })),
    );
  }

  // Built-in roles are created once; admins may edit their permissions afterwards.
  const menus = await odb.select().from(s.menus);
  for (const r of DEFAULT_ROLES) {
    const [role] = await odb
      .insert(s.roles)
      .values({ name: r.name, description: r.description, allUnits: r.allUnits, isSystem: true })
      .onConflictDoNothing({ target: s.roles.name })
      .returning();
    if (role) await odb.insert(s.rolePermissions).values(permissionRows(role.id, r.permissions, menus));
  }
}

async function seedFirstRun(odb: OwnerDb) {
  const [{ n }] = await odb.select({ n: count() }).from(s.users);
  if (n > 0) return;
  if (!env.seed.adminPassword) throw new Error("SEED_ADMIN_PASSWORD is required for the first run");

  const [unit] = await odb
    .insert(s.units)
    .values({ code: env.seed.unitCode.toUpperCase(), name: env.seed.unitName })
    .onConflictDoUpdate({ target: s.units.code, set: { name: env.seed.unitName } })
    .returning();
  const roleId = async (name: string) => (await odb.select().from(s.roles).where(eq(s.roles.name, name)))[0].id;

  const [admin] = await odb
    .insert(s.users)
    .values({
      username: env.seed.adminUsername.toLowerCase(),
      email: env.seed.adminEmail.toLowerCase(),
      fullName: env.seed.adminName,
      department: "IT",
      passwordHash: await hashPassword(env.seed.adminPassword),
      roleId: await roleId("Admin IT"),
      unitId: unit.id,
    })
    .returning();
  console.log(`[seed] created admin "${admin.username}" for unit ${unit.code}`);

  if (env.seed.demo) await seedDemo(odb, unit, admin.id, await roleId("Viewer"), await roleId("Teknisi"));
}

async function seedDemo(odb: OwnerDb, unit: typeof s.units.$inferSelect, adminId: string, viewerRole: string, techRole: string) {
  const day = (n: number) => new Date(Date.now() - n * 86_400_000);
  // Nobody knows this password; an admin uses "Atur ulang password" to hand out a real one.
  const unusable = await hashPassword(randomBytes(24).toString("hex"));
  const people = new Map<string, { id: string; fullName: string }>(); // employee id, by demo key
  for (const p of demoPeople) {
    const [u] = await odb
      .insert(s.users)
      .values({
        username: p.username,
        email: `${p.username}@contoh.co.id`,
        fullName: p.fullName,
        department: p.department,
        passwordHash: unusable,
        roleId: p.key === "yoga" ? techRole : viewerRole,
        unitId: unit.id,
      })
      .returning();
    const [e] = await odb.insert(s.employees).values({ unitId: unit.id, fullName: p.fullName, department: p.department, userId: u.id }).returning();
    people.set(p.key, e);
  }

  const docType = async (key: string) => (await odb.select().from(s.documentTypes).where(eq(s.documentTypes.key, key)))[0];
  const addDocument = async (eventId: string, key: string, at: Date, complete: boolean) => {
    const t = await docType(key);
    const [{ num }] = (await odb.execute(
      sql`select next_doc_number(${unit.id}, ${t.numberPrefix}, ${at.toISOString().slice(0, 10)}::date) as num`,
    )) as unknown as { num: string }[];
    await odb.insert(s.documents).values({
      unitId: unit.id,
      docTypeId: t.id,
      docNumber: num,
      eventId,
      status: complete ? "complete" : "waiting_signature",
      isLegacy: complete,
      docDate: at.toISOString().slice(0, 10),
      createdBy: adminId,
      completedAt: complete ? at : null,
    });
  };

  for (const a of demoAssets) {
    const pic = a.pic ? people.get(a.pic)! : null;
    const groupCode = `IT.${a.group}-${unit.code}`;
    const [row] = await odb
      .insert(s.assets)
      .values({
        unitId: unit.id,
        assetNumber: `${unit.code}-IT8024-${a.n}`,
        area: "KBIC",
        owningDepartment: "3RGIT",
        assetGroup: groupCode,
        wipAccountingClass: "3RGIT-323",
        description: a.desc,
        serialNumber: `${groupCode}-${a.n.slice(-3)}`,
        criticality: a.crit,
        spec: { manufacture: a.make, machine_device_name: a.model },
        masterSyncedAt: day(8),
        status: a.status,
        employeeId: pic?.id ?? null,
        location: a.location,
        condition: a.condition,
        accessories: a.group === "NBPC" ? "Charger, tas" : null,
        deviceInfo: a.n === "NBK001" ? demoDeviceInfo : {},
        createdBy: adminId,
        updatedBy: adminId,
        createdAt: day(a.last.daysAgo + 30),
      })
      .returning();

    const event = (type: string, at: Date, extra: Partial<typeof s.assetEvents.$inferInsert> = {}) =>
      odb
        .insert(s.assetEvents)
        .values({ assetId: row.id, unitId: unit.id, eventType: type, occurredAt: at, createdBy: adminId, ...extra })
        .returning()
        .then((r) => r[0]);

    await event("register", day(a.last.daysAgo + 30), { afterState: { status: "available" }, note: "Masuk dari data master aset" });
    const at = day(a.last.daysAgo);
    const note = a.last.note ?? null;
    const ticketNo = a.last.ticket ?? null;
    switch (a.last.type) {
      case "handover": {
        const needsPaper = a.n === "NBK001";
        const e = await event("handover", at, {
          beforeState: { status: "available", employee_id: null, pic_name: null, location: "Gudang IT" },
          afterState: { status: "in_use", employee_id: pic!.id, pic_name: pic!.fullName, location: a.location },
          note,
          docStatus: needsPaper ? "waiting" : "complete",
        });
        await addDocument(e.id, "bast", at, !needsPaper);
        break;
      }
      case "repair":
        await event("repair", at, {
          beforeState: { status: "in_use", location: "Pabrik Cikarang" },
          afterState: { status: "repair", location: a.location, details: { repair_by: "vendor", estimated_done: day(-6).toISOString().slice(0, 10) } },
          note,
          ticketNo,
        });
        break;
      case "move":
        await event("move", at, { beforeState: { location: a.last.from }, afterState: { location: a.location }, note });
        break;
      case "lost": {
        const e = await event("lost", at, {
          beforeState: { status: "in_use", location: "Remote · Surabaya" },
          afterState: { status: "lost", location: null },
          note,
          docStatus: "waiting",
        });
        await addDocument(e.id, "ba_lost", at, false);
        break;
      }
      case "upgrade":
      case "maintenance":
        await event(a.last.type, at, { note });
        break;
    }
  }
  console.log(`[seed] demo data inserted (${demoAssets.length} assets, ${demoPeople.length} people)`);
}
