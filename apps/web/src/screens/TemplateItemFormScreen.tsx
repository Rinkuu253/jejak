import { notFound, redirect } from "next/navigation";
import { ButtonLink } from "@/components/elements/Button";
import { PageHeader } from "@/components/blocks/PageHeader";
import { TemplateItemForm } from "@/components/sections/TemplateItemForm";
import { api, ApiError, requireCan, type TemplateDetail } from "@/lib/api";

/** "Tambah item pemeriksaan" (no itemId) or "Ubah item pemeriksaan" (itemId given). */
export async function TemplateItemFormScreen({ templateId, itemId }: { templateId: string; itemId?: string }) {
  const session = await requireCan("pm.view");
  const canEdit = session.permissions.includes("pm.update") && !session.unitId;
  if (!canEdit) redirect("/maintenance/templates");

  const template = await api<TemplateDetail>(`/pm/templates/${encodeURIComponent(templateId)}`).catch((e) => {
    if (e instanceof ApiError && (e.status === 404 || e.status === 422)) return null;
    throw e;
  });
  if (!template) notFound();
  const item = itemId ? template.items.find((x) => x.id === itemId) : undefined;
  if (itemId && !item) notFound();
  const groups = Array.from(new Set(template.items.map((i) => i.itemGroup)));

  return (
    <>
      <PageHeader
        title={item ? "Ubah item pemeriksaan" : "Tambah item pemeriksaan"}
        subtitle={template.name}
        actions={<ButtonLink href="/maintenance/templates" scroll={false}>Kembali ke template</ButtonLink>}
      />
      <div className="max-w-[720px]">
        <TemplateItemForm key={item?.id ?? "new"} templateId={template.id} item={item ?? undefined} existingGroups={groups} backHref="/maintenance/templates" />
      </div>
    </>
  );
}
