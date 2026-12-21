import { notFound, redirect } from "next/navigation";
import { ButtonLink } from "@/components/elements/Button";
import { PageHeader } from "@/components/blocks/PageHeader";
import { UnitForm } from "@/components/sections/UnitForm";
import { api, requireCan, type UnitDetail } from "@/lib/api";

/** One page for both "Ubah unit" (id given) and "Tambah unit" (no id). */
export async function UnitDetailScreen({ id }: { id?: string }) {
  const session = await requireCan("units.view");
  const can = (p: string) => session.permissions.includes(p);
  // Unit-limited roles can't create or edit units (API enforces it too).
  const global = !session.unitId;
  if (!id && !(global && can("units.create"))) redirect("/units");

  const units = await api<UnitDetail[]>("/master/units");
  const unit = id ? units.find((u) => u.id === id) : undefined;
  if (id && !unit) notFound();

  return (
    <>
      <PageHeader
        title={unit ? unit.name : "Tambah unit"}
        subtitle={unit ? `Kode ${unit.code} · ${unit.assetCount} aset` : "Daftar unit (PT). Data aset dan pengguna dipisah per unit."}
        badge={unit && <span className="t-id font-normal text-ink-muted">{unit.code}</span>}
        actions={<ButtonLink href="/units" scroll={false}>Kembali ke daftar</ButtonLink>}
      />
      <UnitForm
        key={unit?.id ?? "new"}
        unit={unit}
        canEdit={global && (unit ? can("units.update") : can("units.create"))}
        canDelete={global && can("units.delete")}
      />
    </>
  );
}
