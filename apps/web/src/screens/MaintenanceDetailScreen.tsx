import Link from "next/link";
import { notFound } from "next/navigation";
import { Button, ButtonLink, buttonClass } from "@/components/elements/Button";
import { Card } from "@/components/elements/Card";
import { Chip } from "@/components/elements/Chip";
import { Icon } from "@/components/elements/Icon";
import { ConfirmCard, FindingsCard, FinishForm, PhotosCard, ReportUpload, StartButton } from "@/components/sections/PmCards";
import { PmChecklist } from "@/components/sections/PmChecklist";
import { api, ApiError, requireCan, type Person, type ScheduleDetail } from "@/lib/api";
import { formatDate, formatDateTime, formatRange, formatSlot } from "@/lib/format";
import { AGREED_VIA_LABEL, PM_CONDITION_LABEL, PM_STATUS_META } from "@/lib/labels";

const Info = ({ label, title, children }: { label: string; title: string; children: React.ReactNode }) => (
  <Card className="gap-1">
    <span className="t-label text-ink-muted">{label}</span>
    <span className="t-strong">{title}</span>
    <span className="t-caption text-ink-muted">{children}</span>
  </Card>
);

/** How the PM tool's result was matched to the asset, in plain words. */
const MATCHED_LABEL: Record<string, string> = { asset_number: "nomor aset", bios_serial: "nomor seri BIOS", hostname: "hostname", manual: "dipilih manual" };

export async function MaintenanceDetailScreen({ id }: { id: string }) {
  const session = await requireCan("pm.view");
  const data = await api<{ schedule: ScheduleDetail; technicians: Person[] }>(`/pm/schedules/${encodeURIComponent(id)}`).catch((e) => {
    if (e instanceof ApiError && (e.status === 404 || e.status === 422)) notFound();
    throw e;
  });
  const s = data.schedule;
  const canUpdate = session.permissions.includes("pm.update");
  const working = s.status === "in_progress" && canUpdate;
  const status = PM_STATUS_META[s.status] ?? { label: s.status, tone: "neutral" as const };
  const todo = s.items.filter((i) => !i.result || i.result.result === "check").length;
  const minutes = s.startedAt ? Math.round(((s.finishedAt ? new Date(s.finishedAt).getTime() : Date.now()) - new Date(s.startedAt).getTime()) / 60_000) : null;

  return (
    <>
      <nav aria-label="Breadcrumb" className="t-label text-ink-muted">
        <Link href={`/maintenance?campaign=${s.campaignId}`}>Maintenance</Link> / {s.assetNumber}
      </nav>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="t-id-title m-0">{s.assetNumber}</h1>
            <Chip tone={status.tone}>{status.label}</Chip>
          </div>
          <span className="text-ink-muted">
            {[s.description, s.model, s.picName && `${s.picName}${s.picDepartment ? ` (${s.picDepartment})` : ""}`, s.location].filter(Boolean).join(" · ")}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <ButtonLink href={`/assets/${encodeURIComponent(s.assetNumber)}`}>Detail aset</ButtonLink>
          {/* While in progress the PDF is a labelled draft, as in the design. */}
          {s.status === "done" || s.status === "in_progress" ? (
            <a
              href={`/api/maintenance/${s.id}/pdf`}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClass({})}
              title={s.status === "done" ? "Lihat atau cetak laporan PDF PM" : "Draf laporan; final setelah PM selesai"}
            >
              <Icon name="file" />
              Lihat laporan PDF
            </a>
          ) : (
            <Button disabled title="Laporan PDF tersedia setelah PM dimulai"><Icon name="file" />Lihat laporan PDF</Button>
          )}
          {canUpdate && ["planned", "agreed", "overdue"].includes(s.status) && (
            <>
              {s.status !== "agreed" && <ButtonLink href={`/maintenance?campaign=${s.campaignId}&tab=all&plan=${s.id}`}>Atur jadwal</ButtonLink>}
              <StartButton id={s.id} />
            </>
          )}
          {working && <FinishForm id={s.id} todo={todo} />}
        </div>
      </header>

      {s.status === "done" && (
        <div className="flex flex-wrap items-center gap-3 rounded-lg bg-success-bg px-4 py-3 text-success-fg">
          <Icon name="check" size={18} strokeWidth={2.5} />
          <span>
            Selesai {s.finishedAt ? formatDateTime(s.finishedAt) : ""} · kondisi {(PM_CONDITION_LABEL[s.overallCondition ?? ""] ?? "—").toLowerCase()}
            {s.nextDueDate && ` · PM berikutnya sekitar ${formatDate(s.nextDueDate)}`}
          </span>
        </div>
      )}

      <section aria-label="Info PM" className="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-4">
        <Info label="Jadwal" title={s.plannedAt ? formatSlot(s.plannedAt) : `${formatDate(s.dueDate)} (belum disepakati)`}>
          {s.agreedWith ? `Disepakati dengan ${s.agreedWith}${s.agreedVia ? ` lewat ${AGREED_VIA_LABEL[s.agreedVia] ?? s.agreedVia}` : ""}` : `Batas waktu ${formatRange(s.windowStart, s.windowEnd)}`}
          {` · ganti jadwal ${s.revisionCount} dari ${s.maxRevisions}`}
        </Info>
        <Card className="gap-1">
          <span className="t-label text-ink-muted">Pengecekan otomatis</span>
          <span className="t-strong">{s.report ? `Diterima ${formatDateTime(s.report.receivedAt)}` : "Belum ada hasil alat PM"}</span>
          <span className="t-caption text-ink-muted">
            {s.report
              ? `${s.report.itemCount} hasil dari alat PM${s.report.matchedBy ? ` · dicocokkan lewat ${MATCHED_LABEL[s.report.matchedBy] ?? s.report.matchedBy}` : ""}`
              : "Unggah hasil pemeriksaan dari alat PM untuk mengisi item otomatis."}
          </span>
          {working && <ReportUpload id={s.id} />}
        </Card>
        <Info
          label="Waktu"
          title={s.startedAt ? `Mulai ${formatDateTime(s.startedAt)}${minutes !== null && s.status === "in_progress" ? ` · berjalan ${minutes} menit` : ""}` : "Belum dimulai"}
        >
          Perkiraan {s.estMinutes} menit · teknisi {s.technicianName ?? "belum ditentukan"} · {s.templateName}
        </Info>
      </section>

      {s.status !== "in_progress" && s.status !== "done" && canUpdate && (
        <p className="m-0 rounded-md bg-page px-4 py-3 text-ink-muted">Checklist bisa diisi setelah PM dimulai.</p>
      )}

      <PmChecklist
        scheduleId={s.id}
        items={s.items}
        canWork={working}
        aside={
          <>
            <FindingsCard id={s.id} items={s.items} findings={s.findings} canWork={working} />
            <PhotosCard id={s.id} photos={s.photos} canWork={working} />
            <ConfirmCard id={s.id} picName={s.picName} signedByName={s.signedByName} signedAt={s.signedAt} canWork={working} />
          </>
        }
      />
    </>
  );
}
