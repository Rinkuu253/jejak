import Link from "@/components/elements/Link";
import { notFound } from "next/navigation";
import { buttonClass } from "@/components/elements/Button";
import { Card } from "@/components/elements/Card";
import { Chip } from "@/components/elements/Chip";
import { Icon } from "@/components/elements/Icon";
import { ScrollTop } from "@/components/blocks/ScrollTop";
import { WorkSteps } from "@/components/blocks/Steps";
import { FilterForm } from "@/components/sections/FilterForm";
import { Pagination } from "@/components/blocks/Pagination";
import { EmptyState } from "@/components/blocks/EmptyState";
import { KpiCard } from "@/components/blocks/KpiCard";
import { PageHeader } from "@/components/blocks/PageHeader";
import { PillLink } from "@/components/blocks/PillLink";
import { AuditMarkButtons } from "@/components/sections/AuditMarkButtons";
import { FinishAuditForm } from "@/components/sections/FinishAuditForm";
import { AuditScanPanel } from "@/components/sections/AuditScanPanel";
import { ApiError, api, requireCan, type AuditCounts, type AuditDetail, type AuditItem } from "@/lib/api";
import { withFrom } from "@/lib/back";
import { formatDateTime, formatNumber } from "@/lib/format";
import { AUDIT_RESULT_META } from "@/lib/labels";

export interface AuditDetailParams { f?: string; q?: string; page?: string; pageSize?: string }

const FILTERS = ["all", "pending", "found", "wrong_location", "missing"] as const;
type Filter = (typeof FILTERS)[number];
const LABEL: Record<Filter, string> = { all: "Semua", pending: "Belum dicek", found: "Ditemukan", wrong_location: "Beda lokasi", missing: "Tidak ada" };

const countOf = (c: AuditCounts, f: Filter) =>
  ({ all: c.total, pending: c.pending, found: c.found, wrong_location: c.wrongLocation, missing: c.missing })[f];

export async function AuditDetailScreen({ id, params }: { id: string; params: AuditDetailParams }) {
  const session = await requireCan("assets.view");
  const canEdit = session.permissions.includes("assets.update");

  const filter: Filter = (FILTERS as readonly string[]).includes(params.f ?? "") ? (params.f as Filter) : "all";
  const q = params.q?.trim() || undefined;
  const pageSize = [10, 25, 50].includes(Number(params.pageSize)) ? Number(params.pageSize) : 25;

  let audit: AuditDetail;
  try {
    audit = await api<AuditDetail>(`/audits/${id}`, { result: filter === "all" ? undefined : filter, q, page: params.page || 1, pageSize });
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  }

  const c = audit.counts;
  const done = c.total - c.pending;
  const pct = c.total ? Math.round((done / c.total) * 100) : 0;
  const finished = !!audit.finishedAt;
  const locked = !canEdit || finished;
  const { toFollow } = audit;
  const href = (f: Filter, page = 1, search?: string) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries({ f: f === "all" ? undefined : f, q: search, pageSize: params.pageSize, page: page > 1 ? String(page) : undefined })) if (v) qs.set(k, v);
    return `/audits/${audit.id}${qs.size ? `?${qs}` : ""}`;
  };
  const here = href(filter, audit.page, q);

  const canRecord = session.permissions.includes("record.create");
  const followLink = <Link href={href(toFollow.first === "missing" ? "missing" : "wrong_location")} scroll={false} className={buttonClass({ variant: "primary" })}>Lihat selisihnya</Link>;
  const next = finished || !canEdit
    ? toFollow.count > 0 && canRecord
      ? { title: `${toFollow.count} selisih belum dicatat di riwayat aset`, text: "Catat pindah lokasi atau kehilangannya supaya data aset sesuai lapangan.", action: followLink }
      : undefined
    : c.pending > 0
      ? { title: `${c.pending} aset lagi yang belum dicek`, text: "Scan labelnya, atau pakai tombol hasil di daftar.", action: <Link href={href("pending")} scroll={false} className={buttonClass({ variant: "primary" })}>Lihat yang belum dicek</Link> }
      : toFollow.count > 0 && canRecord
        ? { title: `Semua sudah dicek, ada ${toFollow.count} selisih`, text: "Catat pindah lokasi atau kehilangannya supaya data aset sesuai lapangan.", action: followLink }
        : { title: "Semua sudah dicek", text: "Audit bisa diselesaikan. Hasilnya terkunci, tapi bisa dibuka lagi.", action: <FinishAuditForm id={audit.id} finished={false} pending={0} primary /> };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={audit.title}
        subtitle={[audit.location, `mulai ${formatDateTime(audit.startedAt)}`, audit.createdByName && `oleh ${audit.createdByName}`]
          .filter(Boolean)
          .join(" · ")}
        badge={finished ? <Chip tone="success">Selesai</Chip> : <Chip tone="info">Berjalan</Chip>}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/audits" className={buttonClass({})} scroll={false}>
              Semua audit
            </Link>
            {canEdit && <FinishAuditForm id={audit.id} finished={finished} pending={c.pending} />}
          </div>
        }
      />

      <ScrollTop />
      <WorkSteps
        label="Tahap audit"
        steps={[
          { label: "Cek aset di lapangan", done: finished || c.pending === 0, note: `${done} dari ${c.total} dicek` },
          { label: "Tindak lanjuti selisih", done: (finished || c.pending === 0) && toFollow.count === 0, note: toFollow.count ? `${toFollow.count} belum dicatat` : "tidak ada" },
          { label: "Selesaikan audit", done: finished, note: audit.finishedAt ? formatDateTime(audit.finishedAt) : undefined },
        ]}
        title={next?.title}
        text={next?.text}
      >
        {next?.action}
      </WorkSteps>

      <section aria-label="Kemajuan audit" className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <KpiCard label="Sudah dicek" value={`${formatNumber(done)} / ${formatNumber(c.total)}`} sub={`${pct}% dari aset unit`} color="var(--primary)" />
        <KpiCard label="Ditemukan" value={formatNumber(c.found)} sub="sesuai daftar" color="var(--success-solid)" />
        <KpiCard label="Beda lokasi" value={formatNumber(c.wrongLocation)} sub="perlu dipindah atau dicatat" color="var(--warning-solid)" />
        <KpiCard label="Tidak ada" value={formatNumber(c.missing)} sub="perlu ditelusuri" color="var(--danger-fg)" />
      </section>

      {canEdit && !finished && (
        <Card as="section" aria-labelledby="h-scan" className="gap-3">
          <h2 id="h-scan" className="t-section m-0">Scan label aset</h2>
          <p className="m-0 text-ink-muted">
            Scan QR di stiker aset dan aset itu dicatat &ldquo;ditemukan&rdquo;. Untuk hasil lain, pakai tombol di daftar bawah.
          </p>
          <AuditScanPanel auditId={audit.id} disabled={locked} />
        </Card>
      )}

      {finished && (
        <p role="status" className="m-0 rounded-md bg-neutral-bg px-4 py-3 text-ink-muted">
          Audit sudah selesai. Hasilnya tidak bisa diubah sampai dibuka lagi.
        </p>
      )}

      <div role="group" aria-label="Saring hasil" className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <PillLink key={f} href={href(f, 1, q)} label={LABEL[f]} count={countOf(c, f)} pressed={filter === f} />
        ))}
      </div>

      <FilterForm
        key={`${filter}:${q ?? ""}`}
        basePath={`/audits/${audit.id}`}
        values={{ q }}
        fields={[{ kind: "search", name: "q", label: "Cari aset", placeholder: "Nomor, deskripsi, pemakai, atau lokasi", flex: "flex-[1_1_260px]" }]}
        hidden={{ ...(filter === "all" ? {} : { f: filter }), ...(params.pageSize ? { pageSize: params.pageSize } : {}) }}
      />

      {audit.items.length === 0 ? (
        <EmptyState title={q ? "Tidak ada aset yang cocok" : "Tidak ada aset di sini"}>{q ? "Coba ubah kata kunci atau filter." : "Ganti filter untuk melihat aset lain."}</EmptyState>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0" aria-label="Daftar aset">
          {audit.items.map((item) => (
            <li key={item.id} id={`item-${item.id}`} className="scroll-mt-5">
              <AuditRow item={item} auditId={audit.id} locked={locked} from={canRecord ? `${here}#item-${item.id}` : undefined} />
            </li>
          ))}
        </ul>
      )}
      {audit.matching > 0 && (
        <div className="rounded-lg border border-line bg-card">
          <Pagination page={audit.page} pageSize={pageSize} total={audit.matching} noun="aset" href={(p) => href(filter, p, q)} />
        </div>
      )}
    </div>
  );
}

function AuditRow({ item, auditId, locked, from }: { item: AuditItem; auditId: string; locked: boolean; from?: string }) {
  const meta = AUDIT_RESULT_META[item.result] ?? AUDIT_RESULT_META.pending;
  return (
    <Card className="gap-3 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="font-mono text-[14px] font-semibold text-ink">{item.assetNumber}</span>
          <span className="text-[14px] text-ink">
            {[item.model ?? item.description, item.picName ? `dipakai ${item.picName}` : "stok IT"].filter(Boolean).join(" · ")}
          </span>
          <span className="t-caption text-ink-muted">
            {item.assetLocation ?? "Lokasi belum diisi"}
            {item.scannedAt && ` · dicatat ${formatDateTime(item.scannedAt)}${item.scannedByName ? ` oleh ${item.scannedByName}` : ""}`}
          </span>
        </div>
        <Chip tone={meta.tone}>{meta.label}</Chip>
      </div>
      {(item.result === "wrong_location" || item.result === "missing") && (
        item.followedUp ? (
          <span className="t-label flex items-center gap-1.5 text-success-fg"><Icon name="check" />Perubahannya sudah dicatat</span>
        ) : from && (
          <Link href={withFrom(`/record?asset=${encodeURIComponent(item.assetNumber)}&type=${item.result === "missing" ? "lost" : "move"}`, from)} className="t-label self-start font-medium">
            {item.result === "missing" ? "Catat hilang" : "Catat pindah lokasi"}
          </Link>
        )
      )}
      {!locked && <AuditMarkButtons auditId={auditId} assetNumber={item.assetNumber} current={item.result} disabled={locked} />}
    </Card>
  );
}
