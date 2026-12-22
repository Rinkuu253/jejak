import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/blocks/PageHeader";
import { ButtonLink } from "@/components/elements/Button";
import { LaptopModelForm } from "@/components/sections/LaptopModelForm";
import { api, requireCan, type LaptopModel } from "@/lib/api";

/** One page for both "Ubah tipe" (id given) and "Tambah tipe" (no id). */
export async function LaptopModelDetailScreen({ id }: { id?: string }) {
  const session = await requireCan("models.view");
  // The list is shared by all units, so unit-limited roles only look (the API enforces it too).
  const can = (p: string) => !session.unitId && session.permissions.includes(p);
  if (!id && !can("models.create")) redirect("/laptop-models");
  const models = await api<LaptopModel[]>("/laptop-models");
  const model = id ? models.find((m) => m.id === id) : undefined;
  if (id && !model) notFound();

  return (
    <>
      <PageHeader
        title={model ? `${model.brand} ${model.name}` : "Tambah tipe laptop"}
        subtitle={model ? `${model.total} laptop${model.gone ? ` · ${model.gone} hilang atau dihapuskan` : ""}` : "Jumlahnya terisi sendiri begitu ada aset dengan merek dan tipe ini."}
        actions={<ButtonLink href="/laptop-models">Kembali ke daftar</ButtonLink>}
      />
      <LaptopModelForm
        key={model?.id ?? "new"}
        model={model}
        models={models}
        canEdit={can(model ? "models.update" : "models.create")}
        canDelete={can("models.delete")}
      />
    </>
  );
}
