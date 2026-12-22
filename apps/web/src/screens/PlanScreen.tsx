import { notFound, redirect } from "next/navigation";
import { ButtonLink } from "@/components/elements/Button";
import { PageHeader } from "@/components/blocks/PageHeader";
import { PlanForm } from "@/components/sections/PlanForm";
import { safeBack } from "@/lib/back";
import { api, ApiError, requireCan, type EmployeeOptions, type Person, type ScheduleDetail } from "@/lib/api";

export async function PlanScreen({ id, from }: { id: string; from?: string }) {
  const session = await requireCan("pm.view");
  if (!session.permissions.includes("pm.update")) redirect("/maintenance");
  const plan = await api<{ schedule: ScheduleDetail; technicians: Person[] }>(`/pm/schedules/${encodeURIComponent(id)}`).catch((e) => {
    if (e instanceof ApiError && (e.status === 404 || e.status === 422)) return null;
    throw e;
  });
  if (!plan) notFound();
  const people = session.permissions.includes("employees.view") ? (await api<EmployeeOptions>("/employees/options")).employees : [];
  const s = plan.schedule;
  const back = safeBack(from, `/maintenance?campaign=${s.campaignId}`);

  return (
    <>
      <PageHeader
        title="Atur jadwal"
        subtitle={<span className="t-id text-[13px]">{s.assetNumber} · {s.picName ?? "Stok IT"}</span>}
        actions={<ButtonLink href={back} scroll={false}>Kembali</ButtonLink>}
      />
      <div className="max-w-[720px]">
        <PlanForm key={s.id} schedule={s} technicians={plan.technicians} people={people} backHref={back} />
      </div>
    </>
  );
}
