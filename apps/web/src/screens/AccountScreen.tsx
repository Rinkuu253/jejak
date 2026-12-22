import { Avatar } from "@/components/elements/Avatar";
import { Card } from "@/components/elements/Card";
import { DefinitionItem } from "@/components/blocks/DefinitionItem";
import { PageHeader } from "@/components/blocks/PageHeader";
import { AppCard } from "@/components/sections/AppCard";
import { PasswordForm } from "@/components/sections/PasswordForm";
import { getUnits, requireSession } from "@/lib/api";
import { initials } from "@/lib/format";

export async function AccountScreen() {
  const [session, units] = await Promise.all([requireSession(), getUnits()]);
  const unit = units.find((u) => u.id === session.homeUnitId);
  return (
    <>
      <PageHeader title="Akun saya" subtitle="Data akunmu dan password untuk masuk." />
      <div className="flex max-w-[1100px] flex-wrap items-start gap-5">
        <Card as="section" aria-labelledby="h-profile" className="flex-[1_1_380px] gap-4">
          <div className="flex items-center gap-3">
            <Avatar initials={initials(session.name)} />
            <h2 id="h-profile" className="t-section m-0">{session.name}</h2>
          </div>
          <dl className="m-0 grid grid-cols-2 gap-x-5 gap-y-3.5">
            <DefinitionItem label="Username"><span className="t-id font-normal">{session.username}</span></DefinitionItem>
            <DefinitionItem label="Role">{session.roleName}</DefinitionItem>
            <DefinitionItem label="Unit">{unit?.name ?? "—"}</DefinitionItem>
            <DefinitionItem label="Data yang bisa dilihat">{session.allUnits ? "Semua unit" : "Unit sendiri"}</DefinitionItem>
          </dl>
          <p className="t-caption m-0 text-ink-muted">Nama, role dan unit diatur oleh admin IT di menu Pengguna.</p>
        </Card>
        <PasswordForm />
        <AppCard />
      </div>
    </>
  );
}
