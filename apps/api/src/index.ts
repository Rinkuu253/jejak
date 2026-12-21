/**
 * Serverless entry for Vercel (Elysia preset, Bun runtime): exports the app, never calls .listen().
 * Migrations and seeding do not run here: Vercel runs `bun run db:bootstrap` as the build command
 * (see vercel.json), once per deployment, before the deployment goes live.
 * Docker/Coolify keep using src/main.ts, which bootstraps at startup and listens.
 */
import { Elysia } from "elysia";
import { routes } from "./interface/http/routes";

export default new Elysia().use(routes);
