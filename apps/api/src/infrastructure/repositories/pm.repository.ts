import { and, asc, count, desc, eq, ilike, inArray, ne, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { ChecklistRow, ChecklistTemplateItem, GuideRecord, PmRepository, ScheduleRow, ScheduleTab, TemplateDetail, TemplateSummary } from "../../application/ports";
import type { Tx } from "../db/client";
import {
  assetEvents,
  assets,
  attachments,
  deviceReports,
  documents,
  kbArticles,
  kbFeedback,
  kbVersions,
  pmCampaigns,
  pmChecklistItems,
  pmChecklistTemplates,
  pmFindings,
  pmResults,
  pmRevisions,
  pmScheduleItems,
  pmSchedules,
  units,
  users,
} from "../db/schema";

const pic = alias(users, "pic");
const holderName = sql<string | null>`coalesce(${pic.fullName}, ${assets.picName})`;
const tech = alias(users, "tech");
const author = alias(users, "author");

/** The day a schedule happens: the agreed date if any, else the generated due date (Jakarta time). */
const dayOf = sql`coalesce(("pm_schedules"."planned_at" at time zone 'Asia/Jakarta')::date, "pm_schedules"."due_date")`;
const weekStart = sql`date_trunc('week', now() at time zone 'Asia/Jakarta')::date`;
const thisWeek = sql`${dayOf} between ${weekStart} and ${weekStart} + 6`;
const model = sql<string | null>`coalesce(
  (select concat_ws(' ', lm.brand, lm.name) from laptop_models lm where lm.id = "assets"."laptop_model_id"),
  nullif(trim(concat_ws(' ', "assets"."spec"->>'manufacture', "assets"."spec"->>'machine_device_name')), ''),
  "assets"."device_info"->>'model')`;

const TAB: Record<ScheduleTab, SQL | undefined> = {
  week: sql`${thisWeek} and "pm_schedules"."status" <> 'cancelled'`,
  planned: sql`"pm_schedules"."status" = 'planned'`,
  agreed: sql`"pm_schedules"."status" in ('agreed', 'in_progress')`,
  done: sql`"pm_schedules"."status" = 'done'`,
  overdue: sql`"pm_schedules"."status" = 'overdue'`,
  all: undefined,
};

const like = (q: string) => `%${q.replace(/[%_\\]/g, "\\$&")}%`;
const first = <T>(rows: unknown) => (rows as T[])[0];

const rowColumns = {
  id: pmSchedules.id,
  assetId: assets.id,
  assetNumber: assets.assetNumber,
  description: assets.description,
  model,
  picName: holderName,
  picDepartment: pic.department,
  dueDate: pmSchedules.dueDate,
  windowStart: pmSchedules.windowStart,
  windowEnd: pmSchedules.windowEnd,
  plannedAt: pmSchedules.plannedAt,
  agreedWith: pmSchedules.agreedWith,
  agreedVia: pmSchedules.agreedVia,
  revisionCount: pmSchedules.revisionCount,
  maxRevisions: pmCampaigns.maxRevisions,
  status: pmSchedules.status,
  technicianId: pmSchedules.technicianId,
  technicianName: tech.fullName,
  finishedAt: pmSchedules.finishedAt,
};

export const pmRepository = (tx: Tx): PmRepository => {
  const base = () =>
    tx
      .select(rowColumns)
      .from(pmSchedules)
      .innerJoin(assets, eq(assets.id, pmSchedules.assetId))
      .innerJoin(pmCampaigns, eq(pmCampaigns.id, pmSchedules.campaignId))
      .leftJoin(pic, eq(pic.id, assets.picUserId))
      .leftJoin(tech, eq(tech.id, pmSchedules.technicianId));

  const campaignColumns = {
    id: pmCampaigns.id,
    unitId: pmCampaigns.unitId,
    name: pmCampaigns.name,
    startDate: pmCampaigns.startDate,
    endDate: pmCampaigns.endDate,
    windowDays: pmCampaigns.windowDays,
    maxRevisions: pmCampaigns.maxRevisions,
    intervalMonths: pmCampaigns.intervalMonths,
    holidays: pmCampaigns.holidays,
    scheduleCount: sql<number>`(select count(*)::int from pm_schedules s where s.campaign_id = "pm_campaigns"."id")`,
    doneCount: sql<number>`(select count(*)::int from pm_schedules s where s.campaign_id = "pm_campaigns"."id" and s.status = 'done')`,
  };

  return {
    campaigns: (unitId) =>
      tx
        .select(campaignColumns)
        .from(pmCampaigns)
        .where(unitId ? eq(pmCampaigns.unitId, unitId) : undefined)
        .orderBy(desc(pmCampaigns.startDate)),

    async campaign(id) {
      const [row] = await tx.select(campaignColumns).from(pmCampaigns).where(eq(pmCampaigns.id, id));
      return row ?? null;
    },

    async createCampaign(c, by) {
      const [row] = await tx.insert(pmCampaigns).values({ ...c, createdBy: by }).returning({ id: pmCampaigns.id });
      return row.id;
    },

    async generate(campaignId, perDay) {
      return first<{ n: number }>(await tx.execute(sql`select pm_generate(${campaignId}::uuid, ${perDay}::int) as n`)).n;
    },

    async hasTemplate() {
      const [{ n }] = await tx.select({ n: count() }).from(pmChecklistTemplates).where(eq(pmChecklistTemplates.isActive, true));
      return n > 0;
    },

    async templates() {
      const rows = await tx
        .select({
          id: pmChecklistTemplates.id,
          name: pmChecklistTemplates.name,
          assetGroup: pmChecklistTemplates.assetGroup,
          isActive: pmChecklistTemplates.isActive,
          itemCount: sql<number>`count(${pmChecklistItems.id}) filter (where ${pmChecklistItems.isActive} = true)::int`,
        })
        .from(pmChecklistTemplates)
        .leftJoin(pmChecklistItems, eq(pmChecklistItems.templateId, pmChecklistTemplates.id))
        .groupBy(pmChecklistTemplates.id)
        .orderBy(asc(pmChecklistTemplates.assetGroup), asc(pmChecklistTemplates.name));
      return rows;
    },

    async template(id) {
      const [tpl] = await tx
        .select({
          id: pmChecklistTemplates.id,
          name: pmChecklistTemplates.name,
          assetGroup: pmChecklistTemplates.assetGroup,
          isActive: pmChecklistTemplates.isActive,
        })
        .from(pmChecklistTemplates)
        .where(eq(pmChecklistTemplates.id, id));
      if (!tpl) return null;

      const items = await tx
        .select({
          id: pmChecklistItems.id,
          templateId: pmChecklistItems.templateId,
          sortOrder: pmChecklistItems.sortOrder,
          itemGroup: pmChecklistItems.itemGroup,
          label: pmChecklistItems.label,
          checkType: pmChecklistItems.checkType,
          autoKey: pmChecklistItems.autoKey,
          isActive: pmChecklistItems.isActive,
        })
        .from(pmChecklistItems)
        .where(eq(pmChecklistItems.templateId, id))
        .orderBy(asc(pmChecklistItems.sortOrder), asc(pmChecklistItems.id));

      return { ...tpl, items: items as ChecklistTemplateItem[] };
    },

    async createTemplate(input) {
      const [row] = await tx
        .insert(pmChecklistTemplates)
        .values({
          name: input.name,
          assetGroup: input.assetGroup || null,
          isActive: true,
        })
        .returning({ id: pmChecklistTemplates.id });

      if (input.copyFromId) {
        const existingItems = await tx
          .select()
          .from(pmChecklistItems)
          .where(and(eq(pmChecklistItems.templateId, input.copyFromId), eq(pmChecklistItems.isActive, true)))
          .orderBy(asc(pmChecklistItems.sortOrder));

        if (existingItems.length > 0) {
          await tx.insert(pmChecklistItems).values(
            existingItems.map((item, idx) => ({
              templateId: row.id,
              sortOrder: idx + 1,
              itemGroup: item.itemGroup,
              label: item.label,
              checkType: item.checkType,
              autoKey: item.autoKey,
              isActive: true,
            })),
          );
        }
      }
      return row.id;
    },

    async updateTemplate(id, patch) {
      await tx
        .update(pmChecklistTemplates)
        .set({
          ...(patch.name ? { name: patch.name } : {}),
          ...(patch.assetGroup !== undefined ? { assetGroup: patch.assetGroup || null } : {}),
          ...(patch.isActive !== undefined ? { isActive: patch.isActive } : {}),
        })
        .where(eq(pmChecklistTemplates.id, id));
    },

    async deleteTemplate(id) {
      const [{ count: used }] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(pmSchedules)
        .where(eq(pmSchedules.templateId, id));

      if (used > 0) {
        await tx.update(pmChecklistTemplates).set({ isActive: false }).where(eq(pmChecklistTemplates.id, id));
        return { deleted: false, deactivated: true };
      }

      await tx.delete(pmChecklistItems).where(eq(pmChecklistItems.templateId, id));
      await tx.delete(pmChecklistTemplates).where(eq(pmChecklistTemplates.id, id));
      return { deleted: true, deactivated: false };
    },

    async addItem(templateId, item) {
      let sortOrder = item.sortOrder;
      if (!sortOrder) {
        const [{ maxOrder }] = await tx
          .select({ maxOrder: sql<number>`coalesce(max(${pmChecklistItems.sortOrder}), 0)::int` })
          .from(pmChecklistItems)
          .where(eq(pmChecklistItems.templateId, templateId));
        sortOrder = maxOrder + 1;
      }

      const [row] = await tx
        .insert(pmChecklistItems)
        .values({
          templateId,
          itemGroup: item.itemGroup,
          label: item.label,
          checkType: item.checkType,
          autoKey: item.autoKey ?? null,
          sortOrder,
          isActive: true,
        })
        .returning({ id: pmChecklistItems.id });
      return row.id;
    },

    async updateItem(itemId, patch) {
      await tx
        .update(pmChecklistItems)
        .set({
          ...(patch.itemGroup ? { itemGroup: patch.itemGroup } : {}),
          ...(patch.label ? { label: patch.label } : {}),
          ...(patch.checkType ? { checkType: patch.checkType } : {}),
          ...(patch.autoKey !== undefined ? { autoKey: patch.autoKey } : {}),
          ...(patch.sortOrder !== undefined ? { sortOrder: patch.sortOrder } : {}),
          ...(patch.isActive !== undefined ? { isActive: patch.isActive } : {}),
        })
        .where(eq(pmChecklistItems.id, itemId));
    },

    async deleteItem(itemId) {
      // An item some schedule was held to stays (deactivated), so its locked checklist and results keep their reference.
      const [{ used }] = await tx
        .select({ used: sql<number>`count(*)::int` })
        .from(pmScheduleItems)
        .where(eq(pmScheduleItems.itemId, itemId));
      if (used > 0) {
        await tx.update(pmChecklistItems).set({ isActive: false }).where(eq(pmChecklistItems.id, itemId));
        return { deleted: false, deactivated: true };
      }
      await tx.delete(pmChecklistItems).where(eq(pmChecklistItems.id, itemId));
      return { deleted: true, deactivated: false };
    },

    async reorderItems(templateId, itemIds) {
      for (let i = 0; i < itemIds.length; i++) {
        await tx
          .update(pmChecklistItems)
          .set({ sortOrder: i + 1 })
          .where(and(eq(pmChecklistItems.templateId, templateId), eq(pmChecklistItems.id, itemIds[i])));
      }
    },

    async assetGroups() {
      const rows = await tx
        .selectDistinct({ group: assets.assetGroup })
        .from(assets)
        .where(sql`${assets.assetGroup} is not null and trim(${assets.assetGroup}) <> ''`)
        .orderBy(asc(assets.assetGroup));
      return rows.map((r) => r.group!).filter(Boolean);
    },

    async markOverdue() {
      await tx
        .update(pmSchedules)
        .set({ status: "overdue", updatedAt: new Date() })
        .where(
          and(
            inArray(pmSchedules.status, ["planned", "agreed"]),
            sql`${pmSchedules.windowEnd} < (now() at time zone 'Asia/Jakarta')::date`,
            // A late PM moved to a day still ahead stays planned until that day passes.
            sql`(${pmSchedules.plannedAt} is null or (${pmSchedules.plannedAt} at time zone 'Asia/Jakarta')::date < (now() at time zone 'Asia/Jakarta')::date)`,
          ),
        );
    },

    async summary(campaignId) {
      const r = first<Record<string, number | string>>(
        await tx.execute(sql`
          select
            count(*) filter (where status <> 'cancelled')::int as total,
            count(*) filter (where status in ('agreed', 'in_progress'))::int as agreed,
            count(*) filter (where ${thisWeek} and status <> 'cancelled')::int as this_week,
            count(*) filter (where status = 'done')::int as done,
            count(*) filter (where status = 'agreed' and planned_at < now() - interval '2 hours')::int as missed,
            count(*) filter (where status = 'overdue')::int as overdue,
            count(*) filter (where status = 'planned')::int as planned,
            count(*)::int as all_rows,
            ${weekStart}::text as week_start,
            (${weekStart} + 6)::text as week_end
          from pm_schedules where campaign_id = ${campaignId}::uuid`),
      );
      const n = (k: string) => Number(r[k] ?? 0);
      return {
        total: n("total"),
        agreed: n("agreed"),
        thisWeek: n("this_week"),
        done: n("done"),
        missed: n("missed"),
        overdue: n("overdue"),
        weekStart: String(r.week_start),
        weekEnd: String(r.week_end),
        tabs: { week: n("this_week"), planned: n("planned"), agreed: n("agreed"), done: n("done"), overdue: n("overdue"), all: n("all_rows") },
      };
    },

    async schedules(f) {
      const where = and(
        eq(pmSchedules.campaignId, f.campaignId),
        TAB[f.tab],
        f.q ? or(ilike(assets.assetNumber, like(f.q)), ilike(assets.description, like(f.q)), sql`${holderName} ilike ${like(f.q)}`) : undefined,
      );
      const [items, [{ total }]] = await Promise.all([
        base()
          .where(where)
          .orderBy(asc(dayOf), asc(pmSchedules.plannedAt), asc(assets.assetNumber))
          .limit(f.pageSize)
          .offset((f.page - 1) * f.pageSize),
        tx
          .select({ total: sql<number>`count(*)::int` })
          .from(pmSchedules)
          .innerJoin(assets, eq(assets.id, pmSchedules.assetId))
          .leftJoin(pic, eq(pic.id, assets.picUserId))
          .where(where),
      ]);
      return { items: items as ScheduleRow[], total };
    },

    async schedule(id, userId) {
      const [reportDocument] = await tx
        .select({ id: documents.id, docNumber: documents.docNumber, status: documents.status })
        .from(documents)
        .where(and(eq(documents.pmScheduleId, id), ne(documents.status, "cancelled")))
        .orderBy(desc(documents.createdAt))
        .limit(1);
      const [row] = await tx
        .select({
          ...rowColumns,
          unitId: pmSchedules.unitId,
          unitCode: units.code,
          unitName: units.name,
          campaignId: pmCampaigns.id,
          campaignName: pmCampaigns.name,
          intervalMonths: pmCampaigns.intervalMonths,
          holidays: pmCampaigns.holidays,
          templateId: pmSchedules.templateId,
          templateName: pmChecklistTemplates.name,
          estMinutes: pmSchedules.estMinutes,
          agreedAt: pmSchedules.agreedAt,
          startedAt: pmSchedules.startedAt,
          overallCondition: pmSchedules.overallCondition,
          signedByName: pmSchedules.signedByName,
          signedAt: pmSchedules.signedAt,
          nextDueDate: pmSchedules.nextDueDate,
          location: assets.location,
          serialNumber: assets.serialNumber,
          hostname: assets.hostname,
          biosSerial: assets.biosSerial,
          spec: assets.spec,
          deviceInfo: assets.deviceInfo,
        })
        .from(pmSchedules)
        .innerJoin(assets, eq(assets.id, pmSchedules.assetId))
        .innerJoin(pmCampaigns, eq(pmCampaigns.id, pmSchedules.campaignId))
        .innerJoin(pmChecklistTemplates, eq(pmChecklistTemplates.id, pmSchedules.templateId))
        .innerJoin(units, eq(units.id, pmSchedules.unitId))
        .leftJoin(pic, eq(pic.id, assets.picUserId))
        .leftJoin(tech, eq(tech.id, pmSchedules.technicianId))
        .where(eq(pmSchedules.id, id));
      if (!row) return null;
      const { templateId: _templateId, ...detail } = row;

      // The checklist as it was locked for this schedule, not the template as it is today.
      const items = await tx
        .select({
          id: pmScheduleItems.itemId,
          sortOrder: pmScheduleItems.sortOrder,
          itemGroup: pmScheduleItems.itemGroup,
          label: pmScheduleItems.label,
          checkType: pmScheduleItems.checkType,
          autoKey: pmScheduleItems.autoKey,
        })
        .from(pmScheduleItems)
        .where(eq(pmScheduleItems.scheduleId, id))
        .orderBy(asc(pmScheduleItems.sortOrder), asc(pmScheduleItems.label));
      const itemIds = items.map((i) => i.id);
      const [results, guides, votes, findings, photos, revisions, [report]] = await Promise.all([
        tx.select().from(pmResults).where(eq(pmResults.scheduleId, id)),
        itemIds.length
          ? tx
              .select({ itemId: kbArticles.checklistItemId, articleId: kbArticles.id, title: kbArticles.title, v: kbVersions })
              .from(kbArticles)
              .innerJoin(kbVersions, eq(kbVersions.id, kbArticles.currentVersionId))
              .where(and(inArray(kbArticles.checklistItemId, itemIds), eq(kbArticles.status, "published")))
          : Promise.resolve([]),
        tx.select().from(kbFeedback).where(and(eq(kbFeedback.scheduleId, id), eq(kbFeedback.userId, userId))),
        tx
          .select({
            id: pmFindings.id,
            itemId: pmFindings.itemId,
            itemLabel: sql<string | null>`coalesce(${pmScheduleItems.label}, ${pmChecklistItems.label})`,
            description: pmFindings.description,
            actionTaken: pmFindings.actionTaken,
            partReplaced: pmFindings.partReplaced,
            ticketNo: pmFindings.ticketNo,
            followUp: pmFindings.followUp,
            createdAt: pmFindings.createdAt,
            createdByName: author.fullName,
          })
          .from(pmFindings)
          .leftJoin(pmChecklistItems, eq(pmChecklistItems.id, pmFindings.itemId))
          .leftJoin(pmScheduleItems, and(eq(pmScheduleItems.scheduleId, pmFindings.scheduleId), eq(pmScheduleItems.itemId, pmFindings.itemId)))
          .leftJoin(author, eq(author.id, pmFindings.createdBy))
          .where(eq(pmFindings.scheduleId, id))
          .orderBy(asc(pmFindings.createdAt)),
        tx
          .select({
            id: attachments.id,
            fileName: attachments.fileName,
            kind: attachments.kind,
            createdAt: attachments.createdAt,
            storageKey: attachments.storageKey,
            mimeType: attachments.mimeType,
          })
          .from(attachments)
          .where(and(eq(attachments.pmScheduleId, id), inArray(attachments.kind, ["pm_photo_before", "pm_photo_after"])))
          .orderBy(asc(attachments.createdAt)),
        tx
          .select({
            id: pmRevisions.id,
            oldAt: pmRevisions.oldAt,
            newAt: pmRevisions.newAt,
            requestedBy: pmRevisions.requestedBy,
            counted: pmRevisions.counted,
            reason: pmRevisions.reason,
            createdAt: pmRevisions.createdAt,
            createdByName: author.fullName,
          })
          .from(pmRevisions)
          .leftJoin(author, eq(author.id, pmRevisions.createdBy))
          .where(eq(pmRevisions.scheduleId, id))
          .orderBy(desc(pmRevisions.createdAt)),
        tx
          .select({ receivedAt: deviceReports.receivedAt, matchedBy: deviceReports.matchedBy, payload: deviceReports.payload })
          .from(deviceReports)
          .where(eq(deviceReports.scheduleId, id))
          .orderBy(desc(deviceReports.receivedAt))
          .limit(1),
      ]);

      const rows: ChecklistRow[] = items.map((i) => {
        const res = results.find((r) => r.itemId === i.id);
        const g = guides.find((x) => x.itemId === i.id);
        const guide: GuideRecord | null = g
          ? {
              articleId: g.articleId,
              versionId: g.v.id,
              title: g.title,
              version: g.v.version,
              summary: g.v.summary,
              steps: (Array.isArray(g.v.steps) ? g.v.steps : []).map((s: any) => String(s?.text ?? s)),
              passCriteria: g.v.passCriteria,
              failCriteria: g.v.failCriteria,
              failAction: g.v.failAction,
              changeNote: g.v.changeNote,
              createdAt: g.v.createdAt,
              myVote: votes.find((v) => v.versionId === g.v.id)?.helpful ?? null,
            }
          : null;
        return {
          id: i.id,
          sortOrder: i.sortOrder,
          itemGroup: i.itemGroup,
          label: i.label,
          checkType: i.checkType as "auto" | "manual",
          autoKey: i.autoKey,
          result: res ? { result: res.result, source: res.source, value: res.value, note: res.note } : null,
          guide,
        };
      });
      // Same tolerant key lookup as parseDeviceReport ("items", "Items", "checks", …).
      const payload = (report?.payload ?? {}) as Record<string, unknown>;
      const items_ = Object.entries(payload).find(([k]) => ["items", "checks", "results", "checklist"].includes(k.toLowerCase()))?.[1];
      return {
        ...(detail as Omit<typeof detail, "holidays"> & { holidays: string[] }),
        revisions,
        reportDocument: reportDocument ?? null,
        items: rows,
        findings,
        photos,
        report: report ? { receivedAt: report.receivedAt, matchedBy: report.matchedBy, itemCount: Array.isArray(items_) ? items_.length : 0 } : null,
      } as never;
    },

    async reschedule(id, newAt, requestedBy, reason, by) {
      await tx.execute(sql`select pm_reschedule(${id}::uuid, ${newAt.toISOString()}::timestamptz, ${requestedBy}, ${reason}::text, ${by}::uuid)`);
    },

    async update(id, patch) {
      await tx.update(pmSchedules).set({ ...patch, updatedAt: new Date() }).where(eq(pmSchedules.id, id));
    },

    async setResult(s, itemId, r, by) {
      const values = { result: r.result, source: r.source, value: r.value, note: r.note, guideVersionId: r.guideVersionId ?? null, updatedBy: by, updatedAt: new Date() };
      await tx
        .insert(pmResults)
        .values({ unitId: s.unitId, scheduleId: s.id, itemId, ...values })
        .onConflictDoUpdate({ target: [pmResults.scheduleId, pmResults.itemId], set: values });
    },

    async saveDeviceReport(s, r, by) {
      await tx.insert(deviceReports).values({
        unitId: s.unitId,
        assetId: s.assetId,
        scheduleId: s.id,
        assetNumber: r.assetNumber,
        hostname: r.hostname,
        biosSerial: r.biosSerial,
        matchedBy: r.matchedBy,
        payload: r.payload,
        uploadedBy: by,
      });
    },

    async updateAssetDevice(assetId, d, by) {
      await tx
        .update(assets)
        .set({
          deviceInfo: d.deviceInfo,
          ...(d.biosSerial ? { biosSerial: d.biosSerial } : {}),
          ...(d.hostname ? { hostname: d.hostname } : {}),
          updatedBy: by,
          updatedAt: new Date(),
        })
        .where(eq(assets.id, assetId));
    },

    async addFinding(s, f, by) {
      const [row] = await tx.insert(pmFindings).values({ unitId: s.unitId, scheduleId: s.id, ...f, createdBy: by }).returning({ id: pmFindings.id });
      return row.id;
    },

    async updateFinding(scheduleId, findingId, f) {
      const rows = await tx
        .update(pmFindings)
        .set(f)
        .where(and(eq(pmFindings.id, findingId), eq(pmFindings.scheduleId, scheduleId)))
        .returning({ id: pmFindings.id });
      return rows.length > 0;
    },

    async deleteFinding(scheduleId, findingId) {
      const rows = await tx
        .delete(pmFindings)
        .where(and(eq(pmFindings.id, findingId), eq(pmFindings.scheduleId, scheduleId)))
        .returning({ id: pmFindings.id });
      return rows.length > 0;
    },

    async addPhotos(s, kind, files, by) {
      if (!files.length) return;
      await tx.insert(attachments).values(
        files.map((f) => ({
          unitId: s.unitId,
          assetId: s.assetId,
          pmScheduleId: s.id,
          kind,
          fileName: f.fileName,
          storageKey: f.storageKey,
          mimeType: f.mimeType,
          sizeBytes: f.sizeBytes,
          createdBy: by,
        })),
      );
    },

    async recordMaintenanceEvent(s, note, by) {
      const [e] = await tx
        .insert(assetEvents)
        .values({ assetId: s.assetId, unitId: s.unitId, eventType: "maintenance", occurredAt: new Date(), note, createdBy: by })
        .returning({ id: assetEvents.id });
      return e.id;
    },

    async createReport(s, eventId, rule, by) {
      const day = new Date().toISOString().slice(0, 10);
      const { n } = first<{ n: string }>(await tx.execute(sql`select next_doc_number(${s.unitId}::uuid, ${rule.prefix}, ${day}::date) as n`));
      await tx.insert(documents).values({ unitId: s.unitId, docTypeId: rule.docTypeId, docNumber: n, eventId, pmScheduleId: s.id, docDate: day, createdBy: by });
      await tx.update(assetEvents).set({ docStatus: "waiting" }).where(eq(assetEvents.id, eventId));
      return n;
    },

    async feedback(s, articleId, versionId, helpful, userId) {
      await tx
        .delete(kbFeedback)
        .where(and(eq(kbFeedback.scheduleId, s.id), eq(kbFeedback.userId, userId), eq(kbFeedback.versionId, versionId)));
      await tx.insert(kbFeedback).values({ unitId: s.unitId, articleId, versionId, scheduleId: s.id, userId, helpful });
    },
  };
};
