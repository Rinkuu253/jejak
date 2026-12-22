import { ButtonLink, buttonClass } from "@/components/elements/Button";
import { Icon } from "@/components/elements/Icon";
import { EmptyState } from "@/components/blocks/EmptyState";
import { KpiCard } from "@/components/blocks/KpiCard";
import { FilterForm } from "@/components/sections/FilterForm";
import { PageHeader } from "@/components/blocks/PageHeader";
import { Pagination } from "@/components/blocks/Pagination";
import { PillLink } from "@/components/blocks/PillLink";
import { KnowledgeTable } from "@/components/sections/KnowledgeTable";
import { api, requireCan, type KbArticleRow, type KbStats, type Session } from "@/lib/api";
import { formatNumber } from "@/lib/format";

export interface KnowledgeParams {
  kind?: string;
  status?: string;
  q?: string;
  page?: string;
}

const KINDS: [string, string][] = [
  ["", "Semua"],
  ["checklist_guide", "Panduan item"],
  ["troubleshooting", "Troubleshooting"],
  ["sop", "SOP"],
  ["how_to", "Cara melakukan"],
  ["reference", "Referensi"],
];
const STATUSES = [
  { value: "published", label: "Terbit" },
  { value: "review", label: "Perlu ditinjau" },
  { value: "draft", label: "Draf" },
];
const PAGE_SIZE = 10;

export async function KnowledgeScreen({ params }: { params: KnowledgeParams }) {
  const session: Session = await requireCan("kb.view");
  const canEdit = session.permissions.includes("kb.update") || session.permissions.includes("kb.create");

  const page = Math.max(1, Number(params.page) || 1);
  const [stats, list] = await Promise.all([
    api<KbStats>("/knowledge/stats"),
    api<{ items: KbArticleRow[]; total: number }>("/knowledge/articles", {
      kind: params.kind,
      status: params.status,
      q: params.q,
      page,
      pageSize: PAGE_SIZE,
    }),
  ]);

  const href = (p: Partial<KnowledgeParams>) => {
    const qs = new URLSearchParams();
    const merged = { kind: params.kind, status: params.status, q: params.q, page: String(page), ...p };
    for (const [k, v] of Object.entries(merged)) if (v && !(k === "page" && v === "1")) qs.set(k, v);
    return `/knowledge${qs.size ? `?${qs}` : ""}`;
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Panduan & knowledge"
        subtitle="Cara cek dan cara memperbaiki, ditulis sekali. Muncul di layar PM untuk semua teknisi."
        actions={
          canEdit && (
            <ButtonLink variant="primary" href="/knowledge/new">
              <Icon name="plus" /> Tulis panduan
            </ButtonLink>
          )
        }
      />

      <section aria-label="Ringkasan panduan" className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
        <KpiCard label="Panduan terbit" value={formatNumber(stats.published)} sub="dipakai teknisi di layar PM" />
        <KpiCard
          label="Item tanpa panduan"
          value={formatNumber(stats.withoutGuide)}
          sub={`dari ${formatNumber(stats.activeItems)} item checklist aktif`}
          color="var(--warning-solid)"
        />
        <KpiCard label="Perlu ditinjau" value={formatNumber(stats.dueForReview)} sub="sudah lewat jadwal tinjau" color="var(--accent)" />
        <KpiCard
          label="Dinilai membantu"
          value={stats.helpfulRate === null ? "—" : `${stats.helpfulRate}%`}
          sub={`dari ${formatNumber(stats.feedbackCount)} penilaian teknisi`}
          color="var(--success-solid)"
        />
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Saring jenis" className="flex flex-wrap gap-2">
          {KINDS.map(([k, label]) => (
            <PillLink key={k || "all"} href={href({ kind: k || undefined, page: undefined })} label={label} count={stats.kinds[k] ?? 0} pressed={(params.kind ?? "") === k} />
          ))}
        </div>
        <div className="w-full max-w-[640px]">
          <FilterForm
            basePath="/knowledge"
            values={{ q: params.q, status: params.status }}
            hidden={params.kind ? { kind: params.kind } : undefined}
            fields={[
              { kind: "search", name: "q", label: "Cari", placeholder: "Judul, tag, item…", flex: "flex-[2_1_240px]" },
              { kind: "select", name: "status", label: "Status", all: "Semua status", options: STATUSES, flex: "flex-[1_1_170px]" },
            ]}
          />
        </div>
      </div>

      {list.total === 0 && !params.q && !params.kind && !params.status ? (
        <EmptyState
          title="Belum ada panduan"
          action={
            canEdit && (
              <ButtonLink variant="primary" href="/knowledge/new">
                <Icon name="plus" /> Tulis panduan pertama
              </ButtonLink>
            )
          }
        >
          Panduan menjelaskan cara memeriksa satu item checklist PM, atau cara memperbaiki masalah yang sering muncul.
        </EmptyState>
      ) : (
        <KnowledgeTable
          rows={list.items}
          rowHref={(id) => `/knowledge/${id}`}
          footer={
            list.total > 0 && (
              <Pagination page={page} pageSize={PAGE_SIZE} total={list.total} noun="panduan" href={(p) => href({ page: String(p) })} />
            )
          }
        />
      )}

    </div>
  );
}
