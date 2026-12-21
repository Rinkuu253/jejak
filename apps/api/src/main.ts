import { Elysia } from "elysia";
import { env } from "./config/env";
import { bootstrap } from "./infrastructure/db/bootstrap";
import { routes } from "./interface/http/routes";

await bootstrap();

new Elysia()
  .use(routes)
  .listen({ port: env.port, maxRequestBodySize: env.maxUploadBytes * 6 });

console.log(`[api] listening on :${env.port}`);
