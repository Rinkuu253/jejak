/** `bun run db:bootstrap`: migrate, (re)create the app login, upsert reference data, seed the first admin. */
import { bootstrap } from "./infrastructure/db/bootstrap";

const host = (() => {
  try {
    const u = new URL(process.env.DATABASE_URL ?? "");
    return `${u.hostname}:${u.port || 5432}`;
  } catch {
    return "(DATABASE_URL is not a valid URL)";
  }
})();

console.log(`[bootstrap] migrating ${host}`);
try {
  await bootstrap();
  console.log("[bootstrap] done");
} catch (err) {
  console.error("[bootstrap] FAILED:", err);
  process.exit(1);
}
