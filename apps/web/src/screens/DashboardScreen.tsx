import { Button, ButtonLink } from "@/components/elements/Button";
import { Icon } from "@/components/elements/Icon";
import { Input } from "@/components/elements/Input";
import { PageHeader } from "@/components/blocks/PageHeader";
import { ActivityFeed } from "@/components/sections/ActivityFeed";
import { QrScanner } from "@/components/sections/QrScanner";
import { DepartmentUsage } from "@/components/sections/DepartmentUsage";
import { KpiRow } from "@/components/sections/KpiRow";
import { StatusBreakdown } from "@/components/sections/StatusBreakdown";
import { TodoList } from "@/components/sections/TodoList";
import { api, getUnits, requireWith, selectedUnit, type DashboardData } from "@/lib/api";

export async function DashboardScreen() {
  const unitId = await selectedUnit();
  const [[session, { summary, recent }], units] = await Promise.all([requireWith(null, () => api<DashboardData>("/dashboard", { unitId })), getUnits()]);
  const unitName = units.find((u) => u.id === (session.unitId ?? unitId))?.name;
  const canRecord = session.permissions.includes("record.create");

  return (
    <>
      <PageHeader
        title="Beranda"
        subtitle={unitName ? `Ringkasan aset ${unitName} hari ini` : "Ringkasan aset semua unit hari ini"}
        actions={
          <>
            <form action="/assets" className="w-full min-w-0 md:min-w-[280px] md:w-auto">
              <label>
                <span className="sr-only">Cari aset</span>
                <Input type="search" name="q" placeholder="Cari nomor aset, deskripsi, nomor seri, pemakai…" />
              </label>
            </form>
            <QrScanner label="Scan QR" />
            {canRecord && (
              <ButtonLink variant="primary" href="/record"><Icon name="plus" />Catat perubahan</ButtonLink>
            )}
          </>
        }
      />
      <KpiRow summary={summary} />
      <div className="flex flex-wrap items-start gap-5">
        <ActivityFeed events={recent} />
        <div className="flex min-w-0 flex-[1_1_340px] flex-col gap-5">
          <StatusBreakdown summary={summary} />
          <TodoList summary={summary} canDocs={session.permissions.includes("docs.view")} />
          <DepartmentUsage rows={summary.usageByDepartment} />
        </div>
      </div>
    </>
  );
}
