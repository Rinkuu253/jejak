import { desc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { AssetHistoryRepository } from "../../application/ports";
import type { Tx } from "../db/client";
import { auditItems, audits, pmCampaigns, pmSchedules, users } from "../db/schema";

const scanner = alias(users, "scanner");
const technician = alias(users, "technician");

export const historyRepository = (tx: Tx): AssetHistoryRepository => ({
  audits: (assetId) =>
    tx
      .select({
        id: auditItems.id,
        title: audits.title,
        location: audits.location,
        at: auditItems.scannedAt,
        result: auditItems.result,
        scannedByName: scanner.fullName,
        note: auditItems.note,
      })
      .from(auditItems)
      .innerJoin(audits, eq(audits.id, auditItems.auditId))
      .leftJoin(scanner, eq(scanner.id, auditItems.scannedBy))
      .where(eq(auditItems.assetId, assetId))
      .orderBy(desc(audits.startedAt)),

  maintenance: (assetId) =>
    tx
      .select({
        id: pmSchedules.id,
        campaignName: pmCampaigns.name,
        dueDate: pmSchedules.dueDate,
        plannedAt: pmSchedules.plannedAt,
        status: pmSchedules.status,
        finishedAt: pmSchedules.finishedAt,
        overallCondition: pmSchedules.overallCondition,
        technicianName: technician.fullName,
      })
      .from(pmSchedules)
      .innerJoin(pmCampaigns, eq(pmCampaigns.id, pmSchedules.campaignId))
      .leftJoin(technician, eq(technician.id, pmSchedules.technicianId))
      .where(eq(pmSchedules.assetId, assetId))
      .orderBy(desc(pmSchedules.dueDate)),
});
