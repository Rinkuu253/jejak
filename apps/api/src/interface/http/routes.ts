import { Elysia, t } from "elysia";
import { createAsset, importAssets, updateAsset } from "../../application/asset-import";
import { assetLabelsPdf } from "../../application/asset-labels";
import { changePassword, login, logout } from "../../application/auth";
import { NotFoundError } from "../../application/errors";
import type { Session } from "../../application/ports";
import { uploadAssetReport } from "../../application/maintenance";
import { recordEvent } from "../../application/record-event";
import { scopeUnit } from "../../application/scope";
import { DomainError, RECORDABLE_EVENT_TYPES, type EventType } from "../../domain/asset";
import type { DocMode } from "../../domain/documents";
import { ASSET_CONDITIONS, ASSET_STATUSES, type AssetCondition, type AssetStatus } from "../../domain/values";
import { env } from "../../config/env";
import { buildAssetWorkbook, readAssetWorkbook } from "../../infrastructure/excel/asset-workbook";
import { authGateway } from "../../infrastructure/repositories/auth.gateway";
import { unitOfWork as uow } from "../../infrastructure/repositories";
import { hashPassword, verifyPassword } from "../../infrastructure/security/password";
import { signToken } from "../../infrastructure/security/token";
import { s3Storage } from "../../infrastructure/storage/s3";
import { clientIp } from "./client-ip";
import { authPlugin, me, requires } from "./auth-plugin";
import { errorPlugin } from "./error-plugin";
import { documentRoutes } from "./document-routes";
import { masterRoutes } from "./master-routes";
import { auditRoutes } from "./audit-routes";
import { bitlockerRoutes } from "./bitlocker-routes";
import { emailRoutes } from "./email-routes";
import { employeeRoutes } from "./employee-routes";
import { laptopModelRoutes } from "./laptop-model-routes";
import { licenseRoutes } from "./license-routes";
import { networkRoutes } from "./network-routes";
import { knowledgeRoutes } from "./knowledge-routes";
import { pmRoutes } from "./pm-routes";
import { reportRoutes } from "./report-routes";

const files = (v: unknown): File[] =>
  ([] as unknown[]).concat(v ?? []).filter((f): f is File => f instanceof File && f.size > 0);

const authDeps = { auth: authGateway, verifyPassword, hashPassword, signToken };
const str = t.Optional(t.String());
const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const xlsx = (body: ArrayBuffer, name: string) =>
  new Response(body, { headers: { "content-type": XLSX, "content-disposition": `attachment; filename="${name}"` } });
const today = () => new Date().toISOString().slice(0, 10);

/** Code of the unit the file is for: the picked unit, else the user's own. */
const unitCodeFor = (s: Session, unitId?: string) =>
  uow(s, async (r) => (await r.units.list(scopeUnit(s, unitId) ?? s.homeUnitId))[0]?.code);
const pick = <T extends string>(list: readonly T[], v?: string) => (list.includes(v as T) ? (v as T) : undefined);

export const routes = new Elysia()
  .use(errorPlugin)
  .use(authPlugin)
  .use(masterRoutes)
  .use(documentRoutes)
  .use(pmRoutes)
  .use(knowledgeRoutes)
  .use(auditRoutes)
  .use(bitlockerRoutes)
  .use(networkRoutes)
  .use(employeeRoutes)
  .use(emailRoutes)
  .use(licenseRoutes)
  .use(laptopModelRoutes)
  .use(reportRoutes)
  .get("/health", () => ({ ok: true }))

  .post(
    "/auth/login",
    ({ body, headers }) => login(authDeps, body.identifier, body.password, clientIp(headers)),
    { body: t.Object({ identifier: t.String(), password: t.String() }) },
  )
  .get("/auth/me", ({ session }) => ({ user: session }), { beforeHandle: requires() })
  .post("/auth/logout", async ({ claims }) => (await logout(authGateway, claims), { ok: true }), { beforeHandle: requires() })
  .post(
    "/auth/password",
    ({ session, body, headers }) => changePassword({ ...authDeps, uow }, me(session), body.currentPassword, body.newPassword, clientIp(headers)),
    { beforeHandle: requires(), body: t.Object({ currentPassword: t.String(), newPassword: t.String() }) },
  )

  .get("/units", ({ session }) => uow(me(session), (r) => r.units.list(me(session).unitId)), { beforeHandle: requires() })

  .get(
    "/dashboard",
    ({ session, query }) =>
      uow(me(session), async (r) => {
        const unitId = scopeUnit(me(session), query.unitId);
        const [summary, recent] = await Promise.all([r.dashboard.summary(unitId), r.events.recent(unitId, 6)]);
        return { summary, recent };
      }),
    { beforeHandle: requires("home.view"), query: t.Object({ unitId: str }) },
  )

  .get(
    "/assets",
    ({ session, query }) =>
      uow(me(session), async (r) => {
        const unitId = scopeUnit(me(session), query.unitId);
        const page = Math.max(1, Number(query.page) || 1);
        const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 10));
        const [result, facets] = await Promise.all([
          r.assets.search({
            unitId,
            status: pick<AssetStatus>(ASSET_STATUSES, query.status),
            q: query.q?.trim() || undefined,
            assetGroup: query.group || undefined,
            department: query.department || undefined,
            location: query.location || undefined,
            laptopModelId: query.model || undefined,
            page,
            pageSize,
          }),
          r.assets.facets(unitId),
        ]);
        return { ...result, facets, page, pageSize };
      }),
    {
      beforeHandle: requires("assets.view"),
      query: t.Object({ unitId: str, status: str, q: str, group: str, department: str, location: str, model: t.Optional(t.Union([t.String({ format: "uuid" }), t.Literal("")])), page: str, pageSize: str }),
    },
  )

  .get(
    "/assets/template",
    async ({ session, query }) => {
      const code = await unitCodeFor(me(session), query.unitId);
      return xlsx(await buildAssetWorkbook([], { defaultUnitCode: code, withStatus: false }), "jejak-template-aset.xlsx");
    },
    { beforeHandle: requires("assets.create"), query: t.Object({ unitId: str }) },
  )

  .get(
    "/assets/export",
    async ({ session, query }) => {
      const s = me(session);
      const unitId = scopeUnit(s, query.unitId);
      const rows = await uow(s, (r) => r.imports.exportRows(unitId));
      const code = unitId ? await unitCodeFor(s, unitId) : "semua-unit";
      return xlsx(await buildAssetWorkbook(rows, { withStatus: true }), `jejak-aset-${code}-${today()}.xlsx`);
    },
    { beforeHandle: requires("assets.export"), query: t.Object({ unitId: str }) },
  )

  // dryRun=true does the whole import in a transaction and rolls it back, so the report is exactly what would happen.
  .post(
    "/assets/import",
    async ({ session, body }) => {
      const file = body.file;
      if (!(file instanceof File) || file.size === 0) throw new DomainError("Pilih file Excel (.xlsx) dulu");
      if (file.size > env.maxUploadBytes) throw new DomainError("File terlalu besar");
      const parsed = await readAssetWorkbook(await file.arrayBuffer()).catch((e: Error) => {
        if (e.message === "NOT_XLSX") throw new DomainError("File harus berformat .xlsx (Excel). Simpan ulang file .xls / .csv sebagai .xlsx.");
        if (e.message === "TOO_LARGE") throw new DomainError("Isi file Excel ini terlalu besar. Pecah jadi beberapa file, atau salin datanya ke template baru.");
        if (e.message === "NO_HEADER") throw new DomainError("Kolom \"Nomor Aset\" tidak ditemukan di 5 baris pertama. Pakai template dari tombol Unduh template.");
        throw e;
      });
      return importAssets({ uow }, me(session), { ...parsed, unitId: body.unitId || undefined, dryRun: body.dryRun !== "false" });
    },
    {
      beforeHandle: requires("assets.create"),
      type: "multipart/form-data",
      body: t.Object({ file: t.Any(), unitId: str, dryRun: str }),
    },
  )

  // Sticker sheet; numbers are comma-separated. Declared before "/assets/:number" so it isn't read as an asset.
  .get(
    "/assets/labels",
    async ({ session, query }) => {
      const pdf = await assetLabelsPdf(uow, me(session), query.numbers.split(","));
      return new Response(pdf as BodyInit, { headers: { "content-type": "application/pdf", "content-disposition": 'inline; filename="label-aset.pdf"' } });
    },
    { beforeHandle: requires("assets.view"), query: t.Object({ numbers: t.String() }) },
  )

  .get(
    "/assets/lookup",
    ({ session, query }) =>
      uow(me(session), async (r) => {
        const asset = await r.assets.findByNumberOrSerial(query.q.trim(), scopeUnit(me(session), query.unitId));
        if (!asset) throw new NotFoundError("Aset tidak ditemukan");
        // Recent events let the form offer "which entry are you correcting?".
        return { asset, events: (await r.events.listForAsset(asset.id)).slice(0, 10) };
      }),
    { beforeHandle: requires("assets.view"), query: t.Object({ q: t.String(), unitId: str }) },
  )

  .patch("/assets/:number", ({ session, params, body }) => updateAsset({ uow }, me(session), params.number, body.fields), {
    beforeHandle: requires("assets.update"),
    body: t.Object({ fields: t.Record(t.String(), t.String()) }),
  })

  // PM tool report.json for an asset with no PM in progress (bulk upload): refreshes the asset's device info only.
  .post(
    "/assets/:number/device-report",
    async ({ session, params, body }) => {
      const file = body.file;
      if (!(file instanceof File) || file.size === 0) throw new DomainError("Pilih file hasil alat PM dulu");
      if (file.size > 5 * 1024 * 1024) throw new DomainError("File hasil alat terlalu besar");
      let raw: unknown;
      try {
        raw = JSON.parse(await file.text());
      } catch {
        throw new DomainError("File bukan JSON yang valid");
      }
      return uploadAssetReport({ uow }, me(session), params.number, raw);
    },
    { beforeHandle: requires("assets.update"), type: "multipart/form-data", body: t.Object({ file: t.Any() }) },
  )

  // Existing values to suggest in the "Tambah aset" form.
  .get(
    "/assets/options",
    ({ session, query }) =>
      uow(me(session), async (r) => {
        const s = me(session);
        const [facets, models, employees, employeeDepartments] = await Promise.all([
          r.assets.facets(scopeUnit(s, query.unitId)),
          r.laptopModels.list({}),
          r.employees.options(s.permissions.includes("assets.view")),
          r.employees.departments(s.unitId ?? undefined),
        ]);
        return { ...facets, employees, employeeDepartments, laptopModels: models.map(({ brand, name }) => ({ brand, name })) };
      }),
    { beforeHandle: requires("assets.create"), query: t.Object({ unitId: str }) },
  )

  .post(
    "/assets",
    ({ session, body }) =>
      createAsset({ uow }, me(session), {
        fields: body.fields,
        unitId: body.unitId,
        picName: body.picName,
        employeeId: body.employeeId,
        picDepartment: body.picDepartment,
        location: body.location,
        condition: body.condition,
        accessories: body.accessories,
      }),
    {
      beforeHandle: requires("assets.create"),
      body: t.Object({
        fields: t.Record(t.String(), t.String()),
        unitId: str,
        picName: str,
        employeeId: t.Optional(t.Union([t.String({ format: "uuid" }), t.Literal("")])),
        picDepartment: str,
        location: str,
        condition: str,
        accessories: str,
      }),
    },
  )

  .get(
    "/assets/:number",
    ({ session, params }) =>
      uow(me(session), async (r) => {
        const s = me(session);
        const asset = await r.assets.findByNumber(params.number);
        if (!asset || (s.unitId && s.unitId !== asset.unitId)) throw new NotFoundError("Aset tidak ditemukan");
        const canDocs = s.permissions.includes("docs.view");
        const [events, docs, audits, maintenance, [unit], licenses] = await Promise.all([
          r.events.listForAsset(asset.id),
          canDocs ? r.documents.listForAsset(asset.id) : { documents: [], files: [] },
          r.history.audits(asset.id),
          r.history.maintenance(asset.id),
          r.units.list(asset.unitId),
          s.permissions.includes("licenses.view") ? r.licenses.forAsset(asset.id) : null,
        ]);
        return { licenses, asset, events, documents: docs.documents, files: docs.files, audits, maintenance, unit };
      }),
    { beforeHandle: requires("assets.view") },
  )

  // Everything the "Catat perubahan" form needs for one unit.
  .get(
    "/record/options",
    ({ session, query }) =>
      uow(me(session), async (r) => {
        const s = me(session);
        const unitId = scopeUnit(s, query.unitId) ?? s.homeUnitId;
        const [rules, numbers, locations, units, employees, departments, spares] = await Promise.all([
          r.documents.rules(),
          r.documents.peekNumbers(unitId, new Date()),
          r.assets.locations(unitId),
          r.units.list(s.unitId),
          r.employees.options(s.permissions.includes("assets.view")),
          r.employees.departments(s.unitId ?? undefined),
          s.permissions.includes("assets.view") ? r.assets.spares(unitId) : [],
        ]);
        return { rules: rules.filter((x) => x.required), numbers, locations, units: units.map(({ id, name }) => ({ id, name })), employees, departments, spares };
      }),
    { beforeHandle: requires("record.create"), query: t.Object({ unitId: str }) },
  )

  .post(
    "/events",
    ({ session, body }) =>
      recordEvent({ uow, storage: s3Storage, maxUploadBytes: env.maxUploadBytes, appEnv: env.appEnv }, me(session), {
        assetNumber: body.assetNumber,
        type: body.type as EventType,
        occurredAt: body.occurredAt,
        picName: body.picName,
        employeeId: body.employeeId,
        picDepartment: body.picDepartment,
        unitId: body.unitId,
        location: body.location,
        condition: pick<AssetCondition>(ASSET_CONDITIONS, body.condition),
        accessories: body.accessories,
        note: body.note,
        repairBy: body.repairBy === "internal" ? "internal" : "vendor",
        ticketNo: body.ticketNo,
        estimatedDone: body.estimatedDone,
        replacementNumber: body.replacementNumber,
        correctsId: body.correctsId,
        docMode: pick<DocMode>(["generate", "upload", "later"], body.docMode),
        documentFiles: files(body.documentFiles),
        photos: files(body.photos),
        attachments: files(body.attachments),
      }),
    {
      beforeHandle: requires("record.create"),
      type: "multipart/form-data",
      body: t.Object({
        assetNumber: t.String(),
        type: t.Union(RECORDABLE_EVENT_TYPES.map((x) => t.Literal(x)) as any),
        occurredAt: t.String(),
        picName: str,
        employeeId: t.Optional(t.Union([t.String({ format: "uuid" }), t.Literal("")])),
        picDepartment: str,
        unitId: str,
        location: str,
        condition: str,
        accessories: str,
        note: str,
        repairBy: str,
        ticketNo: str,
        estimatedDone: str,
        replacementNumber: str,
        correctsId: str,
        docMode: str,
        documentFiles: t.Optional(t.Any()),
        photos: t.Optional(t.Any()),
        attachments: t.Optional(t.Any()),
      }),
    },
  )

  .get(
    "/attachments/:id/url",
    ({ session, params }) =>
      uow(me(session), async (r) => {
        const file = await r.documents.file(params.id);
        // Signed papers sit behind the Dokumen permission; photos and other files follow Data aset.
        if (!file || (file.documentId && !me(session).permissions.includes("docs.view"))) {
          throw new NotFoundError("File tidak ditemukan");
        }
        return { url: await s3Storage.signedUrl(file.storageKey, file.fileName) };
      }),
    { beforeHandle: requires("assets.view"), params: t.Object({ id: t.String({ format: "uuid" }) }) },
  );
