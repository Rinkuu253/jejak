import { PDFDocument, type PDFImage } from "pdf-lib";
import {
  AGREED_VIA_LABEL,
  checkBox,
  COLOR_BORDER,
  COLOR_MUTED,
  COLOR_SUBTLE,
  CONTENT_WIDTH,
  drawFooter,
  drawHeader,
  drawRunningHeader,
  embedFonts,
  embedQr,
  FOLLOW_UP_LABEL,
  formatDocDate,
  formatShort,
  formatSlot,
  formatTime,
  GAP,
  kvGrid,
  LEAD,
  PAD_X,
  PM_CONDITION_LABEL,
  PX,
  REQUESTER_LABEL,
  RESULT_LABEL,
  type Row,
  type Run,
  roundRect,
  sanitize,
  Sheet,
  signBox,
  table,
} from "./layout";
import type { PmReportPdfData } from "./types";

const TITLE = "Laporan preventive maintenance";

export async function generatePmReportPdf(input: PmReportPdfData): Promise<Uint8Array> {
  const data = sanitize(input);
  const { asset, schedule: sch } = data;
  const doc = await PDFDocument.create();
  const s = new Sheet(doc, await embedFonts(doc));

  // Without a numbered PM report document there is no number to print; the QR then carries the asset number.
  const docNumber = data.document?.docNumber || null;
  const draft = !sch.finishedAt;
  const qr = await embedQr(doc, docNumber || asset.assetNumber);
  const ref = `${docNumber ?? "Tanpa nomor"} · ${asset.assetNumber}`;
  doc.setTitle(`${TITLE} ${docNumber ?? asset.assetNumber}`);

  s.onNewPage = (sheet) => drawRunningHeader(sheet, { unit: data.unit, title: "Laporan Preventive Maintenance", ref, qr });
  s.addPage();
  drawHeader(s, {
    unit: data.unit,
    title: TITLE,
    number: docNumber ? `No. ${docNumber}` : "Tanpa nomor dokumen",
    numberMono: !!docNumber,
    subtitle: draft ? `Kampanye ${data.campaignName} · DRAF, PM belum selesai` : `Kampanye ${data.campaignName}`,
    qr,
    qrCaption: docNumber ? "Scan di app Jejak untuk upload hasil TTD" : "Scan di app Jejak untuk buka aset",
  });

  // ---------------------------------------------------------------- A. asset and schedule
  s.heading("A. Data aset dan jadwal");
  const mono = (t?: string | null): Run => ({ text: t || "—", mono: !!t });
  const via = sch.agreedVia ? (AGREED_VIA_LABEL[sch.agreedVia] ?? sch.agreedVia) : null;
  const revision =
    sch.revisionCount > 0
      ? `${sch.revisionCount} dari ${sch.maxRevisions}${sch.lastRevision ? ` (${REQUESTER_LABEL[sch.lastRevision.requestedBy] ?? sch.lastRevision.requestedBy}${sch.lastRevision.reason ? `: ${sch.lastRevision.reason}` : ""})` : ""}`
      : `Belum pernah (maks. ${sch.maxRevisions})`;
  let run = "—";
  if (sch.startedAt) {
    const mins = sch.finishedAt ? Math.round((new Date(sch.finishedAt).getTime() - new Date(sch.startedAt).getTime()) / 60000) : null;
    run = sch.finishedAt ? `${formatTime(sch.startedAt)} – ${formatTime(sch.finishedAt)} · ${mins} menit` : `Mulai ${formatTime(sch.startedAt)} · belum selesai`;
  }
  kvGrid(s, [
    ["Nomor aset", mono(asset.assetNumber)],
    ["Pemakai", [asset.picName, asset.picDepartment].filter(Boolean).join(" · ") || "—"],
    ["Deskripsi", asset.description || "—"],
    ["Lokasi", asset.location || "—"],
    ["Merek & model", asset.model || "—"],
    ["Nomor seri", mono(asset.serialNumber)],
    ["Hostname", mono(asset.hostname)],
    ["Nomor seri BIOS", mono(asset.biosSerial)],
    ["Jadwal", formatSlot(sch.plannedAt)],
    ["Disepakati dengan", [sch.agreedWith, via].filter(Boolean).join(" · ") || "—"],
    ["Ganti jadwal", revision],
    ["Pelaksanaan", run],
  ]);
  s.gap();

  // ---------------------------------------------------------------- B. checklist
  const items = data.items;
  const no = new Map(items.map((it, i) => [it.id, i + 1]));
  const count = (f: (i: (typeof items)[number]) => boolean) => items.filter(f).length;
  const summary = [
    `${count((i) => i.result === "ok")} baik`,
    `${count((i) => i.result === "ng")} bermasalah`,
    `${count((i) => i.source === "auto")} dicek otomatis oleh alat PM`,
  ];
  const unchecked = count((i) => !i.result);
  if (unchecked) summary.push(`${unchecked} belum dicek`);
  s.heading("B. Checklist", summary.join(" · "));

  const rows: Row[] = [];
  let group: string | null = null;
  items.forEach((it, i) => {
    if (it.group !== group) {
      group = it.group;
      rows.push({ group: it.group || "Umum" });
    }
    const result = it.result ? (RESULT_LABEL[it.result] ?? it.result) : "—";
    rows.push({
      cells: [
        String(i + 1),
        it.label,
        it.checkType === "auto" ? "Otomatis" : "Manual",
        { text: result, bold: it.result === "ng" },
        [it.value, it.note].filter(Boolean).join(" · "),
      ],
    });
  });
  table(
    s,
    [
      { header: "#", width: 36 * PX },
      { header: "Item", fr: 1.1 },
      { header: "Cara cek", width: 76 * PX },
      { header: "Hasil", width: 88 * PX },
      { header: "Keterangan", fr: 1 },
    ],
    rows,
    { tight: true },
  );
  s.gap();

  // ---------------------------------------------------------------- C. findings
  s.heading("C. Temuan dan tindak lanjut");
  if (data.findings.length) {
    table(
      s,
      [
        { header: "#", width: 38 * PX },
        { header: "Temuan", fr: 1 },
        { header: "Item", width: 84 * PX },
        { header: "Tindak lanjut", fr: 1 },
        { header: "Status", width: 144 * PX },
      ],
      data.findings.map((f, i) => ({
        cells: [
          String(i + 1),
          f.description,
          f.itemId && no.has(f.itemId) ? String(no.get(f.itemId)) : "—",
          [f.actionTaken, f.partReplaced ? `Part diganti: ${f.partReplaced}` : null].filter(Boolean).join(". ") || "—",
          f.followUp ? (FOLLOW_UP_LABEL[f.followUp] ?? f.followUp) : "—",
        ],
      })),
    );
  } else {
    s.paragraph(draft ? "Belum ada temuan yang dicatat." : "Tidak ada temuan selama PM.", { color: COLOR_MUTED });
  }
  s.gap();

  // ---------------------------------------------------------------- D. photos
  s.heading("D. Foto", undefined, 150 * PX + LEAD);
  if (data.photos.length) {
    const colGap = 12 * PX;
    const w = (CONTENT_WIDTH - colGap * 2) / 3;
    const h = 150 * PX;
    for (let i = 0; i < data.photos.length; i += 3) {
      s.ensure(h + LEAD + 4 * PX);
      for (const [j, p] of data.photos.slice(i, i + 3).entries()) {
        const x = PAD_X + j * (w + colGap);
        roundRect(s.page, x, s.y, w, h, 4 * PX, { fill: COLOR_SUBTLE, border: COLOR_BORDER });
        const img = await embedPhoto(doc, p.bytes, p.mimeType);
        if (img) {
          // Contain inside the frame, centred.
          const scale = Math.min((w - 2) / img.width, (h - 2) / img.height);
          const iw = img.width * scale;
          const ih = img.height * scale;
          s.page.drawImage(img, { x: x + (w - iw) / 2, y: s.y - (h + ih) / 2, width: iw, height: ih });
        } else {
          const t = "[Foto tidak bisa dimuat]";
          s.text(t, x + (w - s.width(t)) / 2, s.y - h / 2 + LEAD / 2, { color: COLOR_MUTED });
        }
        s.text(`${p.stage === "before" ? "Sebelum" : "Sesudah"} · ${formatTime(p.takenAt)}`, x, s.y - h - 4 * PX, { color: COLOR_MUTED });
      }
      s.y -= h + 4 * PX + LEAD + (i + 3 < data.photos.length ? colGap : 0);
    }
  } else {
    s.paragraph("Tidak ada foto.", { color: COLOR_MUTED });
  }
  s.gap();

  // ---------------------------------------------------------------- E. summary
  s.heading("E. Ringkasan");
  // Draw the check boxes inside the value cell after the grid has placed it.
  const boxesTop = s.y;
  kvGrid(
    s,
    [
      ["Hasil akhir", " "],
      ["PM berikutnya", sch.nextDueDate ? formatDocDate(sch.nextDueDate) : "—"],
    ],
    150 * PX,
    1,
  );
  {
    let x = PAD_X + 150 * PX + 8 * PX;
    const top = boxesTop - 4 * PX;
    for (const [key, label] of Object.entries(PM_CONDITION_LABEL)) {
      x += checkBox(s, x, top, sch.overallCondition === key, label) + 14 * PX;
    }
  }
  s.gap();

  // ---------------------------------------------------------------- F. confirmation
  const signH = 150 * PX;
  s.heading("F. Konfirmasi", undefined, signH + LEAD * 2);
  s.paragraph(
    sch.signedByName
      ? "Pemakai menyatakan perangkat sudah dites bersama teknisi dan berfungsi normal."
      : "Pemakai belum mengonfirmasi hasil PM.",
  );
  s.gap(6 * PX);
  s.ensure(signH);
  const colGap = 16 * PX;
  const w = (CONTENT_WIDTH - colGap) / 2;
  signBox(s, PAD_X, s.y, w, {
    label: "Teknisi",
    name: [{ text: sch.technicianName || "—" }],
    sub: sch.finishedAt ? `Selesai ${formatShort(sch.finishedAt)}` : "Belum selesai",
  });
  signBox(s, PAD_X + w + colGap, s.y, w, {
    label: "Pemakai",
    name: [{ text: [sch.signedByName, sch.signedByName && asset.picDepartment].filter(Boolean).join(" · ") || "—" }],
    sub: sch.signedAt ? `Dikonfirmasi di aplikasi Jejak · ${formatShort(sch.signedAt)}` : "Belum dikonfirmasi",
  });
  s.y -= signH;

  // ---------------------------------------------------------------- footers
  const made = data.reportReceivedAt
    ? `Dibuat dari aplikasi Jejak · data otomatis dari alat PM ${formatShort(data.reportReceivedAt)}`
    : "Dibuat dari aplikasi Jejak";
  const total = s.pages.length;
  const refRuns: Run[] = [{ text: docNumber ?? "Tanpa nomor", mono: !!docNumber }, { text: ` · ${asset.assetNumber}` }];
  s.pages.forEach((p, i) => {
    const note: Run[] = draft
      ? [{ text: "Draf · PM belum selesai, belum sah · " }, { text: asset.assetNumber, mono: true }]
      : total === 1
        ? [...refRuns, { text: ` · ${made}` }]
        : i === total - 1
          ? [{ text: made }]
          : refRuns;
    drawFooter(s, p, note, i + 1, total);
  });

  return doc.save();
}

async function embedPhoto(doc: PDFDocument, bytes: Uint8Array | null, mime: string): Promise<PDFImage | null> {
  if (!bytes) return null;
  try {
    if (/png/i.test(mime)) return await doc.embedPng(bytes);
    if (/jpe?g/i.test(mime)) return await doc.embedJpg(bytes);
  } catch {
    // unreadable image: placeholder
  }
  return null;
}
