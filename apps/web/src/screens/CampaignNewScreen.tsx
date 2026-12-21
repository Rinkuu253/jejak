import { redirect } from "next/navigation";
import { ButtonLink } from "@/components/elements/Button";
import { PageHeader } from "@/components/blocks/PageHeader";
import { CampaignForm } from "@/components/sections/CampaignForm";
import { getUnits, requireCan, selectedUnit } from "@/lib/api";

export async function CampaignNewScreen() {
  const [session, unitId, units] = await Promise.all([requireCan("pm.view"), selectedUnit(), getUnits()]);
  if (!session.permissions.includes("pm.create")) redirect("/maintenance");
  const unitName = units.find((u) => u.id === (session.unitId ?? unitId))?.name ?? units.find((u) => u.id === session.homeUnitId)?.name ?? "";

  return (
    <>
      <PageHeader
        title="Buat kampanye maintenance"
        subtitle={unitName || undefined}
        actions={<ButtonLink href="/maintenance" scroll={false}>Kembali ke daftar</ButtonLink>}
      />
      <div className="max-w-[720px]">
        <CampaignForm backHref="/maintenance" />
      </div>
    </>
  );
}
