import { ButtonLink } from "@/components/elements/Button";
import { Icon } from "@/components/elements/Icon";
import { PageHeader } from "@/components/blocks/PageHeader";
import { UnitsTable } from "@/components/sections/UnitsTable";
import { api, requireCan, type UnitDetail } from "@/lib/api";

export async function UnitsScreen() {
  const session = await requireCan("units.view");
  const units = await api<UnitDetail[]>("/master/units");
  const can = (p: string) => session.permissions.includes(p);
  // Unit-limited roles can't create or edit units (API enforces it too); they just see their own.
  const global = !session.unitId;

  return (
    <>
      <PageHeader
        title="Unit"
        subtitle="Daftar unit (PT). Data aset dan pengguna dipisah per unit."
        actions={global && can("units.create") && <ButtonLink variant="primary" href="/units/new"><Icon name="plus" />Tambah unit</ButtonLink>}
      />
      <UnitsTable units={units} />
    </>
  );
}
