import { ButtonLink, buttonClass } from "@/components/elements/Button";
import { Icon } from "@/components/elements/Icon";
import { WorkSteps, type Step } from "@/components/blocks/Steps";
import { FinishForm, StartButton } from "@/components/sections/PmCards";
import type { ScheduleDetail } from "@/lib/api";
import { withFrom } from "@/lib/back";
import { formatDate, formatSlot } from "@/lib/format";
import { PM_CONDITION_LABEL } from "@/lib/labels";

/** One PM from agreed date to signed report, with the button for whatever comes next. */
export function PmSteps({ s, canUpdate, canDocs, canUpload }: { s: ScheduleDetail; canUpdate: boolean; canDocs: boolean; canUpload: boolean }) {
  if (s.status === "cancelled") return null;
  const here = `/maintenance/${s.id}`;
  const started = s.status === "in_progress" || s.status === "done";
  const done = s.status === "done";
  const open = s.items.filter((i) => !i.result || i.result.result === "check");
  const checked = s.items.length - open.length;
  const doc = s.reportDocument;

  const steps: Step[] = [
    { label: "Sepakati jadwal", done: started || s.status === "agreed", note: s.plannedAt ? formatSlot(s.plannedAt) : `batas ${formatDate(s.windowEnd)}` },
    { label: "Isi checklist", done: done || (started && open.length === 0), note: started ? `${checked} dari ${s.items.length} dicek` : undefined, href: "#h-check" },
    { label: "Konfirmasi pemakai", done: !!s.signedByName || done, note: s.signedByName ?? (done ? "dilewati" : "boleh dilewati"), href: "#h-sign" },
    { label: "Selesaikan PM", done, note: s.finishedAt ? formatDate(s.finishedAt) : undefined },
    ...(doc ? [{ label: "Laporan ditandatangani", done: doc.status === "complete", note: doc.docNumber }] : []),
  ];
  const props = { label: "Tahap PM", steps };

  if (done) {
    const summary = `Kondisi ${(PM_CONDITION_LABEL[s.overallCondition ?? ""] ?? "—").toLowerCase()}${s.nextDueDate ? `. PM berikutnya sekitar ${formatDate(s.nextDueDate)}.` : "."}`;
    const waiting = doc?.status === "waiting_signature";
    return (
      <WorkSteps {...props} tone="success" title={waiting ? "PM selesai. Tinggal tanda tangan laporannya" : "PM selesai"} text={waiting ? `${summary} Cetak laporan, minta tanda tangan, lalu upload scan-nya.` : summary}>
        {waiting && canDocs && (
          <a href={`/api/maintenance/${s.id}/pdf`} target="_blank" rel="noopener noreferrer" className={buttonClass({})}><Icon name="file" />Cetak laporan</a>
        )}
        {waiting && canUpload && <ButtonLink variant="primary" href={withFrom(`/documents/${doc.id}/scan`, here)}><Icon name="upload" />Upload scan</ButtonLink>}
        <ButtonLink variant={waiting ? "ghost" : "secondary"} href={`/maintenance?campaign=${s.campaignId}`}>Kembali ke jadwal</ButtonLink>
      </WorkSteps>
    );
  }
  if (!canUpdate) return <WorkSteps {...props} />;

  if (!started) {
    const agreed = s.status === "agreed";
    const plan = <ButtonLink variant={agreed ? "secondary" : "primary"} href={withFrom(`${here}/jadwal`, here)}>{agreed ? "Ganti jadwal" : "Atur jadwal"}</ButtonLink>;
    return (
      <WorkSteps
        {...props}
        title={agreed ? "Jadwal sudah disepakati, PM bisa dimulai" : s.status === "overdue" ? "Batas waktu sudah lewat, atur jadwal baru" : "Sepakati tanggal dan jam dengan atasan pemakai"}
        text={agreed ? "Checklist bisa diisi setelah PM dimulai." : "Kalau perangkatnya sudah ada di tangan, PM bisa langsung dimulai."}
      >
        {plan}
        <StartButton id={s.id} primary={agreed} />
      </WorkSteps>
    );
  }
  if (open.length > 0) {
    return (
      <WorkSteps {...props} title={`${open.length} item lagi yang belum dicek`} text={`Berikutnya: ${open[0]!.label}`}>
        <a href={`#item-${open[0]!.id}`} className={buttonClass({ variant: "primary" })}>Ke item berikutnya</a>
      </WorkSteps>
    );
  }
  return (
    <WorkSteps
      {...props}
      title={s.signedByName ? "Semua sudah siap, tinggal diselesaikan" : "Checklist lengkap"}
      text={s.signedByName ? undefined : `Minta ${s.picName ?? "pemakai"} mencoba perangkatnya dan catat namanya, lalu selesaikan PM.`}
    >
      {!s.signedByName && <a href="#h-sign" className={buttonClass({})}>Catat konfirmasi</a>}
      <FinishForm id={s.id} />
    </WorkSteps>
  );
}
