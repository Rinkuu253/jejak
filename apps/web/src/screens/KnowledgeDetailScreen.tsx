import { notFound } from "next/navigation";
import { ButtonLink } from "@/components/elements/Button";
import { PageHeader } from "@/components/blocks/PageHeader";
import { ArticleEditor } from "@/components/sections/ArticleEditor";
import { api, ApiError, requireCan, type KbArticleDetail, type KbChecklistOption, type Session } from "@/lib/api";
import { formatDateTime } from "@/lib/format";

/** One page for reading and editing a guide (id given) and for writing a new one (no id). */
export async function KnowledgeDetailScreen({ id }: { id?: string }) {
  const session: Session = await requireCan("kb.view");
  const canEdit = session.permissions.includes("kb.update") || session.permissions.includes("kb.create");

  const [article, options] = await Promise.all([
    id
      ? api<KbArticleDetail>(`/knowledge/articles/${encodeURIComponent(id)}`).catch((e) => {
          if (e instanceof ApiError && (e.status === 404 || e.status === 422)) return null;
          throw e;
        })
      : Promise.resolve(null),
    canEdit ? api<KbChecklistOption[]>("/knowledge/checklist-items") : Promise.resolve([] as KbChecklistOption[]),
  ]);
  if (id && !article) notFound();

  return (
    <>
      <PageHeader
        title={article ? article.title : "Tulis panduan baru"}
        subtitle={article ? `Terbit versi ${article.version ?? "—"}${article.reviewedAt ? ` · ditinjau ${formatDateTime(article.reviewedAt)}` : ""}` : "Panduan diterbitkan sebagai versi 1."}
        actions={<ButtonLink href="/knowledge" scroll={false}>Kembali ke daftar</ButtonLink>}
      />
      <ArticleEditor key={article?.id ?? "new"} article={article} options={options} canEdit={canEdit} closeHref="/knowledge" />
    </>
  );
}
