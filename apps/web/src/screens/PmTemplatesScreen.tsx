import Link from "@/components/elements/Link";
import { deleteTemplateAction } from "@/actions/maintenance";
import { buttonClass, ButtonLink } from "@/components/elements/Button";
import { Card } from "@/components/elements/Card";
import { Chip } from "@/components/elements/Chip";
import { Icon } from "@/components/elements/Icon";
import { EmptyState } from "@/components/blocks/EmptyState";
import { PageHeader } from "@/components/blocks/PageHeader";
import { TemplateItemsTable } from "@/components/sections/TemplateItemsTable";
import { api, requireCan, type TemplateDetail, type TemplateSummary } from "@/lib/api";

export interface PmTemplatesParams {
  template?: string;
}

export async function PmTemplatesScreen({ params }: { params: PmTemplatesParams }) {
  const session = await requireCan("pm.view");
  const canEdit = session.permissions.includes("pm.update") && !session.unitId;

  const [templates, groups] = await Promise.all([
    api<TemplateSummary[]>("/pm/templates"),
    api<string[]>("/pm/templates/groups"),
  ]);

  const activeTemplateId = params.template || templates[0]?.id;
  const currentTemplate = activeTemplateId
    ? await api<TemplateDetail>(`/pm/templates/${activeTemplateId}`).catch(() => null)
    : null;

  const baseHref = (p: Partial<PmTemplatesParams>) => {
    const qs = new URLSearchParams();
    const merged = { template: activeTemplateId, ...p };
    for (const [k, v] of Object.entries(merged)) if (v) qs.set(k, v);
    return `/maintenance/templates${qs.size ? `?${qs}` : ""}`;
  };

  const actions = (
    <div className="flex flex-wrap items-center gap-2">
      <ButtonLink variant="secondary" href="/maintenance">
        <Icon name="chevronLeft" /> Kembali ke maintenance
      </ButtonLink>
      {canEdit && (
        <ButtonLink variant="primary" href="/maintenance/templates/new">
          <Icon name="plus" /> Buat template baru
        </ButtonLink>
      )}
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Template checklist PM"
        subtitle="Checklist pemeriksaan preventif standar per kelompok aset (laptop, PC, printer, server, dll)."
        actions={actions}
      />

      {templates.length === 0 ? (
        <EmptyState
          title="Belum ada template checklist"
          action={
            canEdit && (
              <ButtonLink variant="primary" href="/maintenance/templates/new">
                <Icon name="plus" /> Buat template pertama
              </ButtonLink>
            )
          }
        >
          Buat template checklist PM untuk mengatur daftar pemeriksaan yang wajib dilakukan teknisi.
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
          {/* Sidebar / List of Templates */}
          <div className="flex w-full flex-col gap-3 lg:w-72 lg:shrink-0">
            <span className="text-[12px] font-semibold text-ink-muted uppercase tracking-wider">
              Daftar Template ({templates.length})
            </span>

            <div className="flex flex-col gap-2">
              {templates.map((t) => {
                const isSelected = t.id === currentTemplate?.id;
                return (
                  <Link
                    key={t.id}
                    href={baseHref({ template: t.id })}
                    className={`flex flex-col gap-1.5 rounded-lg border p-3.5 transition-colors ${
                      isSelected
                        ? "border-primary bg-primary-soft/40 shadow-xs"
                        : "border-line bg-card hover:bg-page"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[14px] text-ink">{t.name}</span>
                      {!t.isActive && <Chip tone="warning">Nonaktif</Chip>}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[12px] text-ink-muted">
                      <span>{t.itemCount} item</span>
                      <span>•</span>
                      <Chip tone={t.assetGroup ? "accent" : "neutral"}>
                        {t.assetGroup ? `Grup: ${t.assetGroup}` : "Umum (bawaan)"}
                      </Chip>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Active Template Detail & Checklist Items */}
          <div className="min-w-0 flex-1">
            {currentTemplate ? (
              <Card as="section" className="flex flex-col gap-6 p-6">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
                  <div className="flex flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="t-section m-0 text-xl font-bold text-ink">{currentTemplate.name}</h2>
                      <Chip tone={currentTemplate.assetGroup ? "accent" : "neutral"}>
                        {currentTemplate.assetGroup
                          ? `Kelompok Aset: ${currentTemplate.assetGroup}`
                          : "Template bawaan · semua grup aset"}
                      </Chip>
                      {!currentTemplate.isActive && <Chip tone="warning">Nonaktif</Chip>}
                    </div>
                    <p className="m-0 text-[13px] text-ink-muted">
                      {currentTemplate.assetGroup
                        ? `Otomatis digunakan saat kampanye PM untuk aset dengan kelompok "${currentTemplate.assetGroup}".`
                        : "Digunakan sebagai fallback default untuk aset yang tidak memiliki template kelompok spesifik."}
                    </p>
                  </div>

                  {canEdit && (
                    <div className="flex flex-wrap items-center gap-2">
                      <ButtonLink variant="secondary" href={`/maintenance/templates/${currentTemplate.id}/edit`} scroll={false} className="h-9">
                        <Icon name="edit" /> Ubah template
                      </ButtonLink>

                      <form
                        action={async (formData) => {
                          "use server";
                          if (currentTemplate) {
                            formData.set("id", currentTemplate.id);
                            await deleteTemplateAction({}, formData);
                          }
                        }}
                      >
                        <input type="hidden" name="id" value={currentTemplate.id} />
                        <button
                          type="submit"
                          className={buttonClass({ variant: "ghost", className: "inline-flex h-9 items-center gap-1.5 px-3 text-danger-fg! hover:bg-danger-bg! hover:text-danger-fg!" })}
                          title="Hapus template"
                        >
                          <Icon name="trash" /> Hapus
                        </button>
                      </form>
                    </div>
                  )}
                </div>

                <TemplateItemsTable
                  template={currentTemplate}
                  canEdit={canEdit}
                  addHref={`/maintenance/templates/${currentTemplate.id}/items/new`}
                  editItemHref={`/maintenance/templates/${currentTemplate.id}/items/__ITEM__`}
                />
              </Card>
            ) : (
              <EmptyState title="Pilih template checklist">
                Pilih salah satu template di sebelah kiri untuk melihat dan mengatur item checklist.
              </EmptyState>
            )}
          </div>
        </div>
      )}

    </div>
  );
}
