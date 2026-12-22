import { redirect } from "next/navigation";
import { ButtonLink } from "@/components/elements/Button";
import { Card } from "@/components/elements/Card";
import { Icon } from "@/components/elements/Icon";
import { PageHeader } from "@/components/blocks/PageHeader";
import { Pagination } from "@/components/blocks/Pagination";
import { TabLink } from "@/components/blocks/TabLink";
import { ArchiveUploadForm } from "@/components/sections/ArchiveUploadForm";
import { AllDocumentsTable, WaitingTable } from "@/components/sections/DocumentTables";
import { DocumentRulesTable } from "@/components/sections/DocumentRulesTable";
import { FilterForm } from "@/components/sections/FilterForm";
import { api, requireCan, selectedUnit, type DocumentList, type DocumentRule, type DocumentTypeOption } from "@/lib/api";
import { withFrom } from "@/lib/back";
import { DOC_TYPE_SHORT } from "@/lib/labels";

export interface DocumentsParams { tab?: string; q?: string; type?: string; page?: string; pageSize?: string }
type Tab = "waiting" | "all" | "archive" | "rules";

export async function DocumentsScreen({ params }: { params: DocumentsParams }) {
  const [session, unitId] = await Promise.all([requireCan("docs.view"), selectedUnit()]);
  const can = (p: string) => session.permissions.includes(p);
  const tabs: Tab[] = ["waiting", "all", ...(can("docs.create") ? (["archive"] as const) : []), "rules"];
  const tab: Tab = tabs.includes(params.tab as Tab) ? (params.tab as Tab) : "waiting";

  const listQuery =
    tab === "all"
      ? { unitId, q: params.q, type: params.type, page: params.page, pageSize: params.pageSize }
      : { unitId, status: "waiting_signature", page: params.page, pageSize: params.pageSize };
  const [list, types, rules] = await Promise.all([
    api<DocumentList>("/documents", listQuery),
    api<DocumentTypeOption[]>("/documents/types"),
    tab === "rules" ? api<DocumentRule[]>("/documents/rules") : Promise.resolve([]),
  ]);

  const href = (patch: Partial<DocumentsParams>) => {
    const keep = tab === "all" ? { q: params.q, type: params.type, page: params.page, pageSize: params.pageSize } : tab === "waiting" ? { page: params.page, pageSize: params.pageSize } : {};
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries({ tab: tab === "waiting" ? undefined : tab, ...keep, ...patch })) if (v) qs.set(k, v);
    return `/documents${qs.size ? `?${qs}` : ""}`;
  };
  const LABEL: Record<Tab, string> = {
    waiting: `Menunggu tanda tangan (${list.waiting})`,
    all: "Semua dokumen",
    archive: "Upload arsip lama",
    rules: "Aturan dokumen",
  };
  const page = Math.max(1, Number(params.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(params.pageSize) || 10));
  // The last scan of the last page was uploaded: that page no longer exists.
  if (tab === "waiting" && list.items.length === 0 && list.total > 0) redirect(href({ page: String(Math.ceil(list.total / pageSize)) }));

  return (
    <>
      <PageHeader
        title="Dokumen"
        subtitle="Berita acara dan laporan dari setiap catatan aset, beserta scan bertanda tangannya."
        actions={can("docs.create") && <ButtonLink variant="primary" href="/documents?tab=archive"><Icon name="upload" />Upload dokumen</ButtonLink>}
      />
      <Card as="section" flush aria-label="Dokumen">
        <div role="tablist" aria-label="Bagian dokumen" className="flex flex-wrap gap-1 border-b border-line px-3">
          {tabs.map((t) => (
            <TabLink key={t} href={t === "waiting" ? "/documents" : `/documents?tab=${t}`} label={LABEL[t]} selected={t === tab} />
          ))}
        </div>
        <div className="flex flex-col gap-3 p-5">
          {tab === "waiting" && (
            <>
              <p className="m-0 text-ink-muted">Sudah dicetak tapi scan bertanda tangan belum diupload.</p>
              <WaitingTable
                rows={list.items}
                uploadHref={(id) => withFrom(`/documents/${id}/scan`, href({}))}
                canUpload={can("docs.create")}
                footer={list.total > 0 && <Pagination page={page} pageSize={pageSize} total={list.total} noun="dokumen" href={(p) => href({ page: String(p) })} />}
              />
            </>
          )}
          {tab === "all" && (
            <>
              <FilterForm
                basePath="/documents"
                values={{ tab: "all", q: params.q, type: params.type }}
                fields={[
                  { kind: "search", name: "q", label: "Cari", placeholder: "No. dokumen atau nomor aset…", flex: "flex-[2_1_260px]" },
                  { kind: "select", name: "type", label: "Jenis", all: "Semua jenis", options: types.map((t) => ({ value: t.key, label: DOC_TYPE_SHORT[t.key] ?? t.label })), flex: "flex-[1_1_180px]" },
                ]}
                hidden={{ tab: "all" }}
              />
              <AllDocumentsTable
                rows={list.items}
                uploadHref={(id) => withFrom(`/documents/${id}/scan`, href({}))}
                canUpload={can("docs.create")}
                footer={list.total > 0 && <Pagination page={page} pageSize={pageSize} total={list.total} noun="dokumen" href={(p) => href({ page: String(p) })} />}
              />
            </>
          )}
          {tab === "archive" && <ArchiveUploadForm prefixes={types.map((t) => ({ prefix: t.prefix, label: t.label }))} />}
          {tab === "rules" && <DocumentRulesTable rules={rules} canEdit={can("docs.update") && !session.unitId} />}
        </div>
      </Card>
    </>
  );
}
