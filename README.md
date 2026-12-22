# Jejak

Riwayat aset IT: internal IT asset register. Next.js (SSR) · Elysia on Bun · PostgreSQL (external) · AWS S3.

## Deploy (Vercel + Supabase, no server to run)

Two Vercel projects from this repo plus one Supabase project:

| Piece | Where | Root directory |
|---|---|---|
| API | Vercel project, Elysia preset on Bun (`apps/api/vercel.json`) | `apps/api` |
| Web | Vercel project, Next.js | `apps/web` |
| Postgres | Supabase, reached through its **session** pooler (port 5432) | |
| Files | Supabase Storage through its S3 endpoint (or any S3) | |

- API entry is `apps/api/src/index.ts` (exports the app, no `.listen()`). The build command `bun run db:bootstrap`
  runs migrations, the `aset_app` login and the seed once per deployment, before it goes live.
- `DATABASE_URL` = session pooler URL logged in as a role that owns the schema and has CREATEROLE, e.g. `jejak_owner`
  (`postgresql://jejak_owner.<project-ref>:<pw>@aws-…-<region>.pooler.supabase.com:5432/postgres`). The app login
  keeps the `.<project-ref>` suffix automatically. Set `DATABASE_POOL_MAX=3` and `DATABASE_IDLE_TIMEOUT=10`.
  The connection always uses TLS and checks Supabase's certificate. Don't use the transaction pooler (6543). On Supabase the bootstrap also takes every grant away from `anon` and
  `authenticated`, so the public Data API can't reach Jejak's tables or functions.
- S3 on Supabase Storage: `S3_ENDPOINT=https://<project-ref>.storage.supabase.co/storage/v1/s3`,
  `S3_REGION=<project region>`, `S3_FORCE_PATH_STYLE=true`, keys from Storage › S3 Configuration, a private bucket.
- `WEB_PROXY_SECRET` (random, ≥ 32 chars, the same value in both projects): lets the web app tell the API which address a person
  signs in from. Without it the sign-in limit is per account only.
- `BITLOCKER_SECRET` (API only, random, ≥ 32 chars, required): encrypts the BitLocker recovery keys. Keep a copy in a password manager:
  without it the stored keys can't be read, and it can't be swapped for a new one.
- Web env: `API_URL=https://<api project>.vercel.app`, `COOKIE_DOMAIN=` (empty: `vercel.app` cookies must be
  host-only), `COOKIE_SECURE=true`.
- Each project only builds when its own folder changed: Ignored Build Step is
  `git diff --quiet "${VERCEL_GIT_PREVIOUS_SHA:-HEAD^}" HEAD -- .` (run from the root directory), so an `apps/web`
  change doesn't redeploy the API and vice versa. The API has preview deployments off, because its build migrates
  the production database.
- Limit: a Vercel function accepts at most 4.5 MB per request, so one upload (all files of one form together)
  must stay under that until uploads go straight to S3.

## Deploy (Coolify / any Docker host)

1. Create a **Docker Compose** resource pointing at this repo (`docker-compose.yml` at the root).
2. Fill in the environment variables listed in `.env.example` (Coolify picks them up from the compose file).
   Required: `DATABASE_URL`, `JWT_SECRET` (≥ 32 chars), `BITLOCKER_SECRET` (≥ 32 chars, keep a copy elsewhere), `S3_REGION`, `S3_BUCKET`,
   `SEED_ADMIN_PASSWORD`. The `DATABASE_URL` login must be allowed to create roles (Postgres' default superuser is).
3. Attach your HTTPS domain to the `web` service only (port 3000). `api` has no published port and no domain: it is
   reachable just from `web` over the internal Docker network, and the browser never talks to it directly.
   Cookies are set for `COOKIE_DOMAIN` (default `asset-mgmt.satuinti.my.id`, host-only to this app) and are
   named `asetit_session`, `asetit_unit`, `asetit_theme`. Keep `COOKIE_SECURE=true` behind HTTPS.
4. On every start the API (as the `DATABASE_URL` owner) runs migrations, creates or updates the `aset_app` login (password
   derived from `DATABASE_URL` unless `APP_DB_PASSWORD` is set), and grants it table access. All requests then run as `aset_app`, which has no BYPASSRLS. On first
   start it also creates the default roles, the first unit and the admin user (only when the users table is empty). Set `SEED_DEMO_DATA=true` once if you want the sample assets.

Local: `cp .env.example .env && docker compose -f docker-compose.yml -f docker-compose.local.yml up --build`, then open http://localhost:3000.

S3 notes: leave `S3_ACCESS_KEY_ID`/`S3_SECRET_ACCESS_KEY` empty to use an IAM role. Files are uploaded by the API
and downloaded through short-lived signed URLs, so the bucket can stay private and needs no CORS.

## Layout

```
apps/api  (Bun + Elysia + Drizzle)            apps/web  (Next.js + Tailwind v4)
  src/domain          pure rules (no I/O)       src/components/elements   smallest parts: Button, Input, Chip, Card…
  src/application     use cases + ports         src/components/blocks     small compositions: FormField, KpiCard, NavItem…
  src/infrastructure  Drizzle, S3, JWT          src/components/sections   page regions: Sidebar, AssetTable, RecordEventForm…
  src/interface/http  Elysia routes             src/components/layouts    AppShell
  drizzle/            SQL migrations            src/screens               one per page, composes sections
                                                src/app                   thin Next routes → screens
                                                src/actions               server actions (login, record event, prefs)
```

Design tokens live in `apps/web/src/styles/tokens.css` and are mapped to Tailwind utilities in `app/globals.css`
(`bg-card`, `text-ink-muted`, `border-line-control`, `rounded-lg`, …). Light/dark follows `data-theme` on `<html>`.

## Database changes

Tables: edit `apps/api/src/infrastructure/db/schema.ts`, then `cd apps/api && bunx drizzle-kit generate` and commit the new SQL.
Functions, triggers and RLS policies live in hand-written migrations (`bunx drizzle-kit generate --custom`), e.g.
`drizzle/0001_rls_functions.sql`. A new table with `unit_id` needs `ENABLE ROW LEVEL SECURITY` + the `unit_isolation` policy.

## Built so far

Login (sliding-tile hero) · Beranda · Data aset · Detail aset (riwayat, spesifikasi, audit, maintenance, dokumen, info
sistem) · Catat perubahan · Impor / unduh Excel (template, periksa dulu, lalu impor) · Dokumen (upload scan, versi, arsip lama, aturan) ·
Maintenance (kampanye, jadwal + ganti jadwal, checklist, report.json PM Toolkit, temuan, foto, selesai) · Akun saya · Master data: Pengguna, Role & hak akses, Unit. The full ERD schema is in place, including audit
and knowledge-base tables and their SQL functions (`asset_assign`, `next_doc_number`,
`import_asset_master`, `pm_generate`, `pm_reschedule`, `kb_publish`, view `kb_corpus`); their screens come next.
Nav entries for the remaining screens are shown disabled.

## Access model

- A role = a set of `menu.action` permissions (menu × Lihat/Tambah/Ubah/Hapus/Unduh, see `apps/api/src/domain/permissions.ts`)
  plus a scope: **Semua unit** or **Unit sendiri**. Menus without `view` disappear from the sidebar.
- Units are enforced twice: in the API, and by Postgres row level security. Each request runs in a transaction that sets
  `app.unit_id`, `app.all_units` and `app.user_id`; login and session lookups use `find_login` / `find_session`
  (SECURITY DEFINER). Five wrong passwords block sign-in to that account
  from that address for 15 minutes (50 from anywhere); open sessions go on, and "Atur ulang password" lifts the block.
- History is append-only: `asset_events` and `kb_versions` reject UPDATE/DELETE (trigger + column privileges); only
  `asset_events.doc_status` may change. Corrections are new `correction` events pointing at the corrected one.
- A user has exactly one role and one unit. The JWT only identifies the user and session; role, unit and active flag are read on every
  request, so permission changes and deactivation take effect immediately.
- Safeguards: you can't deactivate/delete yourself or change your own role; your own role must keep roles view/edit and
  all-unit access; built-in roles can't be deleted; you can't deactivate your own unit; a unit's code is frozen once assets use it;
  roles/units/users that are still in use can't be deleted (deactivate instead); unit-limited admins can only
  manage users in their own unit; nobody can manage an account or assign a role with more access than their own.
