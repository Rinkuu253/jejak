import { Elysia, t } from "elysia";
import * as kb from "../../application/knowledge";
import { unitOfWork as uow } from "../../infrastructure/repositories";
import { authPlugin, me, requires } from "./auth-plugin";

const deps = { uow };
const str = t.Optional(t.String());
const id = { params: t.Object({ id: t.String({ format: "uuid" }) }) };
const strings = t.Optional(t.Array(t.String()));
const articleFields = {
  title: str,
  kind: str,
  checklistItemId: t.Optional(t.Union([t.String(), t.Null()])),
  assetGroups: strings,
  tags: strings,
  aiUsable: t.Optional(t.Boolean()),
  reviewEveryMonths: t.Optional(t.Number()),
};
const versionFields = {
  summary: str,
  steps: strings,
  passCriteria: t.Optional(t.Union([t.String(), t.Null()])),
  failCriteria: t.Optional(t.Union([t.String(), t.Null()])),
  failAction: t.Optional(t.Union([t.String(), t.Null()])),
  defaultFollowUp: t.Optional(t.Union([t.String(), t.Null()])),
  estMinutes: t.Optional(t.Union([t.Number(), t.Null()])),
  changeNote: str,
};

export const knowledgeRoutes = new Elysia({ prefix: "/knowledge" })
  .use(authPlugin)
  .get("/stats", ({ session }) => kb.knowledgeStats(deps, me(session)), { beforeHandle: requires("kb.view") })
  .get("/checklist-items", ({ session }) => kb.checklistOptions(deps, me(session)), { beforeHandle: requires("kb.view") })
  .get(
    "/articles",
    ({ session, query }) =>
      kb.listArticles(deps, me(session), {
        kind: query.kind || undefined,
        status: (["published", "draft", "review"] as const).includes(query.status as "published") ? (query.status as "published") : undefined,
        q: query.q?.trim() || undefined,
        page: Math.max(1, Number(query.page) || 1),
        pageSize: Math.min(100, Math.max(1, Number(query.pageSize) || 10)),
      }),
    { beforeHandle: requires("kb.view"), query: t.Object({ kind: str, status: str, q: str, page: str, pageSize: str }) },
  )
  .get("/articles/:id", ({ session, params }) => kb.getArticle(deps, me(session), params.id), { beforeHandle: requires("kb.view"), ...id })
  .post("/articles", ({ session, body }) => kb.createArticle(deps, me(session), body), {
    beforeHandle: requires("kb.create"),
    body: t.Object({ ...articleFields, ...versionFields }),
  })
  .patch("/articles/:id", async ({ session, params, body }) => (await kb.updateArticleMeta(deps, me(session), params.id, body), { ok: true }), {
    beforeHandle: requires("kb.update"),
    body: t.Object(articleFields),
    ...id,
  })
  .post("/articles/:id/versions", ({ session, params, body }) => kb.publishVersion(deps, me(session), params.id, body), {
    beforeHandle: requires("kb.update"),
    body: t.Object(versionFields),
    ...id,
  });
