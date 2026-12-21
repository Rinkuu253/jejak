import { Elysia, t } from "elysia";
import * as reports from "../../application/reports";
import { unitOfWork as uow } from "../../infrastructure/repositories";
import { authPlugin, me, requires } from "./auth-plugin";

const deps = { uow };
const str = t.Optional(t.String());
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export const reportRoutes = new Elysia({ prefix: "/reports" })
  .use(authPlugin)
  .get("/overview", ({ session, query }) => reports.reportOverview(deps, me(session), query.campaignId || undefined), {
    beforeHandle: requires("report.view"),
    query: t.Object({ campaignId: str }),
  })
  .get(
    "/pm-schedule",
    async ({ session, query }) => {
      const { buffer, fileName } = await reports.pmScheduleWorkbook(deps, me(session), query.campaignId);
      return new Response(buffer as ArrayBuffer, { headers: { "content-type": XLSX, "content-disposition": `attachment; filename="${fileName}"` } });
    },
    { beforeHandle: requires("report.export"), query: t.Object({ campaignId: t.String() }) },
  );
