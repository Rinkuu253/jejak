import { DomainError } from "../domain/asset";
import { NotFoundError } from "./errors";
import type { Session, UnitOfWork } from "./ports";

interface Deps { uow: UnitOfWork }

const STATUS_LABEL: Record<string, string> = {
  planned: "Direncanakan",
  agreed: "Sudah disepakati",
  in_progress: "Sedang dikerjakan",
  done: "Selesai",
  overdue: "Terlambat",
  cancelled: "Dibatalkan",
};
const CONDITION_LABEL: Record<string, string> = { good: "Baik", fair: "Cukup, ada catatan", poor: "Buruk, perlu tindakan" };
const JAKARTA = "Asia/Jakarta";
/** "13 Nov 2026". A plain date ("2026-11-13") is read as that day in Jakarta, not as UTC. */
const day = (d: Date | string | null) => {
  if (!d) return "";
  const x = typeof d === "string" ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(d) ? `${d}T00:00:00+07:00` : d) : d;
  return x.toLocaleDateString("id-ID", { timeZone: JAKARTA, day: "numeric", month: "short", year: "numeric" });
};
const time = (d: Date | null) => (d ? d.toLocaleTimeString("id-ID", { timeZone: JAKARTA, hour: "2-digit", minute: "2-digit", hour12: false }) : "");

/** Campaign the viewer may see, or null for "all campaigns". An unknown id is an error, not a silent fallback. */
async function scopeCampaign(r: { pm: { campaigns(unitId?: string): Promise<{ id: string; name: string; startDate: string; endDate: string }[]> } }, s: Session, id?: string) {
  const campaigns = await r.pm.campaigns(s.unitId ?? undefined);
  if (!id) return { campaigns, selected: null };
  const found = campaigns.find((c) => c.id === id);
  if (!found) throw new NotFoundError("Kampanye tidak ditemukan");
  return { campaigns, selected: found };
}

/** Everything the reports page shows, in one round trip. */
export function reportOverview(d: Deps, s: Session, campaignId?: string) {
  return d.uow(s, async (r) => {
    const { campaigns, selected } = await scopeCampaign(r, s, campaignId);
    const cid = selected?.id ?? null;
    const [compliance, ages, oldest, refresh, problems, items] = await Promise.all([
      r.reports.compliance(cid),
      r.reports.ageBuckets(),
      r.reports.oldestAssets(10),
      r.reports.groupsDueForRefresh(),
      r.reports.problemAssets(cid, 15),
      r.reports.problemItems(cid, 8),
    ]);
    return {
      campaigns: campaigns.map((c) => ({ id: c.id, name: c.name, startDate: c.startDate, endDate: c.endDate })),
      selected: selected ? { id: selected.id, name: selected.name } : null,
      compliance,
      ages,
      oldest,
      refresh,
      problems: problems.map((p) => ({ ...p, lastAt: p.lastAt?.toISOString() ?? null })),
      items,
    };
  });
}

/** Schedule list of one campaign as an Excel sheet. A campaign is required: the sheet is meant for one plan. */
export function pmScheduleWorkbook(d: Deps, s: Session, campaignId: string) {
  if (!campaignId) throw new DomainError("Pilih kampanye dulu");
  return d.uow(s, async (r) => {
    const { selected } = await scopeCampaign(r, s, campaignId);
    if (!selected) throw new NotFoundError("Kampanye tidak ditemukan");
    const rows = await r.reports.scheduleRows(campaignId);
    // Loaded here, not at the top: it is a big library and only this download needs it.
    const { default: ExcelJS } = await import("exceljs");
    const wb = new ExcelJS.Workbook();
    wb.created = new Date();
    const ws = wb.addWorksheet("Jadwal PM", { views: [{ state: "frozen", ySplit: 1 }] });
    ws.columns = [
      { header: "Tanggal", key: "date", width: 14 },
      { header: "Jam", key: "time", width: 8 },
      { header: "Batas awal", key: "wstart", width: 13 },
      { header: "Batas akhir", key: "wend", width: 13 },
      { header: "Nomor aset", key: "asset", width: 24 },
      { header: "Deskripsi", key: "desc", width: 26 },
      { header: "Model", key: "model", width: 22 },
      { header: "Unit", key: "unit", width: 22 },
      { header: "Lokasi", key: "loc", width: 22 },
      { header: "Pemakai", key: "pic", width: 20 },
      { header: "Departemen", key: "dept", width: 16 },
      { header: "Teknisi", key: "tech", width: 20 },
      { header: "Status", key: "status", width: 18 },
      { header: "Kondisi akhir", key: "cond", width: 22 },
      { header: "Selesai pada", key: "fin", width: 16 },
      { header: "Nomor laporan", key: "report", width: 24 },
    ];
    const head = ws.getRow(1);
    head.font = { bold: true, color: { argb: "FFFFFFFF" } };
    head.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1D5BD6" } };
    head.alignment = { vertical: "middle" };
    head.height = 22;
    for (const x of rows) {
      const planned = x.plannedAt ?? null;
      const dateText = planned ? day(planned) : day(x.dueDate);
      ws.addRow({
        date: dateText,
        time: planned ? time(planned) : "",
        wstart: day(x.windowStart),
        wend: day(x.windowEnd),
        asset: x.assetNumber,
        desc: x.assetDescription ?? "",
        model: x.model ?? "",
        unit: x.unitName,
        loc: x.location ?? "",
        pic: x.picName ?? "",
        dept: x.picDepartment ?? "",
        tech: x.technicianName ?? "",
        status: STATUS_LABEL[x.status] ?? x.status,
        cond: x.overallCondition ? (CONDITION_LABEL[x.overallCondition] ?? x.overallCondition) : "",
        fin: x.finishedAt ? day(x.finishedAt) : "",
        report: x.reportNumber ?? "",
      });
    }
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: ws.columns.length } };
    const fileName = `jadwal-pm-${selected.name.replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-") || "kampanye"}.xlsx`;
    return { buffer: await wb.xlsx.writeBuffer(), fileName };
  });
}
