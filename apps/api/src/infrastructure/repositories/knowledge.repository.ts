import { and, asc, desc, eq, ilike, isNotNull, or, sql, type SQL } from "drizzle-orm";
import type {
  KbArticleDetail,
  KbArticleRow,
  KbChecklistOption,
  KbFilter,
  KbMeta,
  KbPayload,
  KbRepository,
  KbStats,
  KbStatus,
  KbVersionRecord,
} from "../../application/ports";
import type { Tx } from "../db/client";
import { kbArticles, kbFeedback, kbVersions, pmChecklistItems, pmChecklistTemplates, users } from "../db/schema";

/** Review is due when the last review plus `review_every_months` is already past. */
const dueSql = sql<boolean>`(${kbArticles.reviewedAt} is not null
  and ${kbArticles.reviewedAt} + make_interval(months => ${kbArticles.reviewEveryMonths}) <= current_date)`;
const statusSql = sql<KbStatus>`(case
  when ${kbArticles.currentVersionId} is null then 'draft'
  when ${dueSql} then 'review'
  else 'published' end)`;
const helpfulSql = sql<number | null>`(select avg(case when f.helpful then 1.0 else 0.0 end) from kb_feedback f where f.article_id = ${kbArticles.id})`;
const feedbackCountSql = sql<number>`(select count(*)::int from kb_feedback f where f.article_id = ${kbArticles.id})`;

interface Joined {
  a: typeof kbArticles.$inferSelect;
  v: typeof kbVersions.$inferSelect | null;
  item: { label: string } | null;
  status: KbStatus;
  due: boolean;
  helpful: number | null;
  fbCount: number;
}

const rowOf = (r: Joined): KbArticleRow => ({
  id: r.a.id,
  slug: r.a.slug,
  title: r.a.title,
  kind: r.a.kind,
  status: r.status,
  checklistItemId: r.a.checklistItemId,
  checklistLabel: r.item?.label ?? null,
  assetGroups: r.a.assetGroups,
  tags: r.a.tags,
  aiUsable: r.a.aiUsable,
  reviewEveryMonths: r.a.reviewEveryMonths,
  reviewedAt: r.a.reviewedAt,
  version: r.v?.version ?? null,
  currentVersionId: r.a.currentVersionId,
  publishedAt: r.v?.createdAt ?? null,
  helpfulRate: r.helpful === null ? null : Math.round(Number(r.helpful) * 100),
  feedbackCount: Number(r.fbCount),
  dueForReview: r.due,
});

export const knowledgeRepository = (tx: Tx): KbRepository => {
  const baseSelect = () =>
    tx
      .select({
        a: kbArticles,
        v: kbVersions,
        item: { label: pmChecklistItems.label },
        status: statusSql,
        due: dueSql,
        helpful: helpfulSql,
        fbCount: feedbackCountSql,
      })
      .from(kbArticles)
      .leftJoin(kbVersions, eq(kbVersions.id, kbArticles.currentVersionId))
      .leftJoin(pmChecklistItems, eq(pmChecklistItems.id, kbArticles.checklistItemId));

  return {
    async list(f: KbFilter) {
      const conds: SQL[] = [];
      if (f.kind) conds.push(eq(kbArticles.kind, f.kind));
      if (f.status) conds.push(sql`${statusSql} = ${f.status}`);
      if (f.q) {
        const like = `%${f.q.replace(/[%_\\]/g, (m) => `\\${m}`)}%`;
        conds.push(
          or(
            ilike(kbArticles.title, like),
            ilike(pmChecklistItems.label, like),
            sql`exists (select 1 from unnest(${kbArticles.tags}) t where t ilike ${like})`,
          )!,
        );
      }
      const where = conds.length ? and(...conds) : undefined;
      const [rows, [{ total }]] = await Promise.all([
        baseSelect()
          .where(where)
          .orderBy(asc(kbArticles.title))
          .limit(f.pageSize)
          .offset((f.page - 1) * f.pageSize),
        tx
          .select({ total: sql<number>`count(*)::int` })
          .from(kbArticles)
          .leftJoin(pmChecklistItems, eq(pmChecklistItems.id, kbArticles.checklistItemId))
          .where(where),
      ]);
      return { items: rows.map(rowOf), total: Number(total) };
    },

    async stats(): Promise<KbStats> {
      const [pub, due, items, fb, byKind] = await Promise.all([
        tx.select({ n: sql<number>`count(*)::int` }).from(kbArticles).where(isNotNull(kbArticles.currentVersionId)),
        tx.select({ n: sql<number>`count(*)::int` }).from(kbArticles).where(and(isNotNull(kbArticles.currentVersionId), dueSql)),
        tx
          .select({
            active: sql<number>`count(*)::int`,
            without: sql<number>`(count(*) filter (where not exists (
              select 1 from kb_articles a where a.checklist_item_id = ${pmChecklistItems.id} and a.current_version_id is not null)))::int`,
          })
          .from(pmChecklistItems)
          .innerJoin(pmChecklistTemplates, eq(pmChecklistTemplates.id, pmChecklistItems.templateId))
          .where(and(eq(pmChecklistItems.isActive, true), eq(pmChecklistTemplates.isActive, true))),
        tx
          .select({
            n: sql<number>`count(*)::int`,
            helpful: sql<number | null>`avg(case when ${kbFeedback.helpful} then 1.0 else 0.0 end)`,
          })
          .from(kbFeedback),
        tx.select({ kind: kbArticles.kind, n: sql<number>`count(*)::int` }).from(kbArticles).groupBy(kbArticles.kind),
      ]);
      const feedbackCount = Number(fb[0].n);
      const kinds: Record<string, number> = { "": 0 };
      for (const r of byKind) {
        kinds[r.kind] = Number(r.n);
        kinds[""] += Number(r.n);
      }
      return {
        kinds,
        published: Number(pub[0].n),
        dueForReview: Number(due[0].n),
        activeItems: Number(items[0].active),
        withoutGuide: Number(items[0].without),
        feedbackCount,
        helpfulRate: feedbackCount && fb[0].helpful !== null ? Math.round(Number(fb[0].helpful) * 100) : null,
      };
    },

    async detail(id): Promise<KbArticleDetail | null> {
      const [row] = await baseSelect().where(eq(kbArticles.id, id));
      if (!row) return null;
      const versions = await tx
        .select({ v: kbVersions, name: users.fullName })
        .from(kbVersions)
        .leftJoin(users, eq(users.id, kbVersions.createdBy))
        .where(eq(kbVersions.articleId, id))
        .orderBy(desc(kbVersions.version));
      const list: KbVersionRecord[] = versions.map(({ v, name }) => ({
        id: v.id,
        version: v.version,
        summary: v.summary,
        steps: (Array.isArray(v.steps) ? v.steps : []).map((s: any) => String(s?.text ?? s)),
        passCriteria: v.passCriteria,
        failCriteria: v.failCriteria,
        failAction: v.failAction,
        defaultFollowUp: v.defaultFollowUp,
        estMinutes: v.estMinutes,
        changeNote: v.changeNote,
        createdAt: v.createdAt,
        createdByName: name ?? null,
      }));
      return { ...rowOf(row as Joined), versions: list };
    },

    async checklistOptions(): Promise<KbChecklistOption[]> {
      const rows = await tx
        .select({
          id: pmChecklistItems.id,
          label: pmChecklistItems.label,
          itemGroup: pmChecklistItems.itemGroup,
          autoKey: pmChecklistItems.autoKey,
          templateName: pmChecklistTemplates.name,
          guideId: kbArticles.id,
          guideTitle: kbArticles.title,
        })
        .from(pmChecklistItems)
        .innerJoin(pmChecklistTemplates, eq(pmChecklistTemplates.id, pmChecklistItems.templateId))
        .leftJoin(kbArticles, and(eq(kbArticles.checklistItemId, pmChecklistItems.id), isNotNull(kbArticles.currentVersionId)))
        .where(and(eq(pmChecklistItems.isActive, true), eq(pmChecklistTemplates.isActive, true)))
        .orderBy(asc(pmChecklistTemplates.name), asc(pmChecklistItems.sortOrder));
      return rows.map((r) => ({
        id: r.id,
        label: r.label,
        itemGroup: r.itemGroup,
        templateName: r.templateName,
        autoKey: r.autoKey,
        guideArticleId: r.guideId,
        guideTitle: r.guideTitle,
      }));
    },

    async linkedArticle(checklistItemId, exceptId) {
      const [row] = await tx
        .select({ id: kbArticles.id, title: kbArticles.title })
        .from(kbArticles)
        .where(
          and(
            eq(kbArticles.checklistItemId, checklistItemId),
            isNotNull(kbArticles.currentVersionId),
            exceptId ? sql`${kbArticles.id} <> ${exceptId}` : undefined,
          ),
        )
        .limit(1);
      return row ?? null;
    },

    async createArticle(slug, meta: KbMeta) {
      const [row] = await tx
        .insert(kbArticles)
        .values({ ...meta, slug, status: "draft" })
        .returning({ id: kbArticles.id });
      return row.id;
    },

    async updateMeta(id, meta: KbMeta) {
      await tx.update(kbArticles).set({ ...meta, updatedAt: new Date() }).where(eq(kbArticles.id, id));
    },

    async publish(id, payload: KbPayload, changeNote, by) {
      const rows = await tx.execute<{ kb_publish: string }>(
        sql`select kb_publish(${id}::uuid, ${JSON.stringify({ ...payload })}::jsonb, ${changeNote}, ${by}::uuid)`,
      );
      await tx.update(kbArticles).set({ reviewedAt: sql`current_date`, updatedAt: new Date() }).where(eq(kbArticles.id, id));
      return String((rows as unknown as { kb_publish: string }[])[0].kb_publish);
    },
  };
};
