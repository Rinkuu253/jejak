import { notFound, redirect } from "next/navigation";
import { ButtonLink } from "@/components/elements/Button";
import { PageHeader } from "@/components/blocks/PageHeader";
import { TemplateForm } from "@/components/sections/TemplateForm";
import { api, ApiError, requireCan, type TemplateDetail, type TemplateSummary } from "@/lib/api";

/** "Buat template checklist" (no id) or "Ubah template checklist" (id given). */
export async function TemplateFormScreen({ id }: { id?: string }) {
  const session = await requireCan("pm.view");
  const canEdit = session.permissions.includes("pm.update") && !session.unitId;
  if (!canEdit) redirect("/maintenance/templates");

  const [templates, groups, template] = await Promise.all([
    api<TemplateSummary[]>("/pm/templates"),
    api<string[]>("/pm/templates/groups"),
    id
      ? api<TemplateDetail>(`/pm/templates/${encodeURIComponent(id)}`).catch((e) => {
          if (e instanceof ApiError && (e.status === 404 || e.status === 422)) return null;
          throw e;
        })
      : Promise.resolve(null),
  ]);
  if (id && !template) notFound();

  return (
    <>
      <PageHeader
        title={template ? "Ubah template checklist" : "Buat template checklist"}
        subtitle={template ? template.name : "Checklist pemeriksaan standar untuk preventive maintenance"}
        actions={<ButtonLink href="/maintenance/templates" scroll={false}>Kembali ke template</ButtonLink>}
      />
      <div className="max-w-[720px]">
        <TemplateForm
          key={template?.id ?? "new"}
          template={template ?? undefined}
          existingTemplates={templates}
          existingGroups={groups}
          backHref="/maintenance/templates"
        />
      </div>
    </>
  );
}
