import { createHmac } from "node:crypto";

const required = (key: string): string => {
  const v = process.env[key];
  if (!v) throw new Error(`Missing required env var ${key}`);
  return v;
};
const optional = (key: string, fallback = ""): string => process.env[key] || fallback;

export const env = {
  port: Number(optional("PORT", "3001")),
  /** Owner login: runs migrations and seeds at startup only. */
  databaseUrl: required("DATABASE_URL"),
  /** Login the app uses for every request. Created by bootstrap; has no BYPASSRLS, so row level security applies. */
  appDbUser: optional("APP_DB_USER", "aset_app"),
  /** Optional: by default derived from DATABASE_URL, so one connection string is enough. */
  appDbPassword: optional("APP_DB_PASSWORD") || createHmac("sha256", required("DATABASE_URL")).update("jejak:aset_app").digest("base64url"),
  /** Pool for the app login. On Vercel keep it small (3) and close idle connections (10 s). */
  db: {
    poolMax: Number(optional("DATABASE_POOL_MAX", "10")),
    idleTimeout: Number(optional("DATABASE_IDLE_TIMEOUT", "0")),
    connectTimeout: Number(optional("DATABASE_CONNECT_TIMEOUT", "10")),
    prepare: !(/:6543\//.test(required("DATABASE_URL")) || optional("DATABASE_PREPARE") === "false"),
  },
  /** First part of every S3 key: {env}/{unit}/{asset}/{kind}/{yyyy}/{mm}/{uuid}_{variant}.{ext} */
  appEnv: optional("APP_ENV", "prod"),
  jwtSecret: required("JWT_SECRET"),
  /** Shared with the web app: only requests that carry it may say which address the person signs in from. */
  webProxySecret: optional("WEB_PROXY_SECRET"),
  /** Locks the BitLocker recovery keys in the database. Losing it makes every stored key unreadable. */
  bitlockerSecret: required("BITLOCKER_SECRET"),
  jwtExpiresIn: optional("JWT_EXPIRES_IN", "12h"),
  maxUploadBytes: Number(optional("MAX_UPLOAD_MB", "20")) * 1024 * 1024,
  s3: {
    region: required("S3_REGION"),
    bucket: required("S3_BUCKET"),
    accessKeyId: optional("S3_ACCESS_KEY_ID"),
    secretAccessKey: optional("S3_SECRET_ACCESS_KEY"),
    endpoint: optional("S3_ENDPOINT"),
    forcePathStyle: optional("S3_FORCE_PATH_STYLE") === "true",
    signedUrlTtl: Number(optional("S3_SIGNED_URL_TTL_SECONDS", "300")),
  },
  seed: {
    unitCode: optional("SEED_UNIT_CODE", "ACM"),
    unitName: optional("SEED_UNIT_NAME", "PT Contoh Maju"),
    adminUsername: optional("SEED_ADMIN_USERNAME", "admin"),
    adminEmail: optional("SEED_ADMIN_EMAIL", "admin@example.com"),
    adminName: optional("SEED_ADMIN_NAME", "Admin IT"),
    adminPassword: optional("SEED_ADMIN_PASSWORD"),
    demo: optional("SEED_DEMO_DATA") === "true",
  },
};

if (env.jwtSecret.length < 32) throw new Error("JWT_SECRET must be at least 32 characters");
if (env.bitlockerSecret.length < 32) throw new Error("BITLOCKER_SECRET must be at least 32 characters");
if (env.webProxySecret && env.webProxySecret.length < 32) throw new Error("WEB_PROXY_SECRET must be at least 32 characters");
if (!/^[a-z_][a-z0-9_]{0,62}$/.test(env.appDbUser)) throw new Error("APP_DB_USER must be a lowercase Postgres identifier");
if (env.appDbPassword.length < 16) throw new Error("APP_DB_PASSWORD must be at least 16 characters");
