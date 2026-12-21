import { PDFDocument } from "pdf-lib";
import {
  CONDITION_LABEL,
  CONTENT_WIDTH,
  COLOR_BORDER,
  COLOR_MUTED,
  drawFooter,
  drawHeader,
  embedFonts,
  embedQr,
  formatLongDate,
  formatShort,
  GAP,
  LEAD,
  PAD_X,
  PX,
  roundRect,
  type Run,
  sanitize,
  Sheet,
  shortName,
  SIZE,
  signBox,
  table,
} from "./layout";
import type { BeritaAcaraPdfData } from "./types";

interface Party { name: string; dept: string | null; caption: string }
interface Variant {
  title: string;
  /** Sentence before the asset table. */
  lead: string;
  rules: string[];
  /** What each party does: [first, second], used in the party boxes and the signature boxes. */
  roles: [string, string];
  /** Who hands over (first) and who receives (second). */
  parties: (it: Party, user: Party) => [Party, Party];
}

const BLANK = "____________________";
const VARIANTS: Record<string, Variant> = {
  bast: {
    title: "Berita acara serah terima aset IT",
    lead: "Pihak pertama menyerahkan kepada pihak kedua aset IT berikut untuk dipakai menunjang pekerjaan:",
    rules: [
      "Pihak kedua bertanggung jawab menjaga dan memakai aset sesuai kebutuhan pekerjaan.",
      "Kerusakan atau kehilangan wajib dilaporkan ke Departemen IT paling lambat 1x24 jam.",
      "Aset tidak boleh dipindahtangankan, dipinjamkan atau diubah tanpa sepengetahuan Departemen IT.",
      "Aset dikembalikan ke Departemen IT saat mutasi, resign, atau bila diminta, dalam kondisi lengkap.",
    ],
    roles: ["yang menyerahkan", "yang menerima"],
    parties: (it, user) => [it, user],
  },
  ba_return: {
    title: "Berita acara pengembalian aset IT",
    lead: "Pihak pertama mengembalikan kepada pihak kedua aset IT berikut:",
    rules: [
      "Pihak kedua sudah memeriksa kondisi dan kelengkapan aset bersama pihak pertama.",
      "Data pribadi pihak pertama di perangkat sudah dicadangkan atau dihapus sebelum pengembalian.",
      "Sejak tanggal ini tanggung jawab atas aset berpindah ke Departemen IT.",
    ],
    roles: ["yang menyerahkan", "yang menerima"],
    parties: (it, user) => [user, it],
  },
  ba_lost: {
    title: "Berita acara kehilangan aset IT",
    lead: "Pihak kedua melaporkan kepada pihak pertama bahwa aset IT berikut hilang:",
    rules: [
      "Pihak kedua menerangkan kronologi kehilangan dengan sebenar-benarnya.",
      "Laporan polisi atau surat keterangan kehilangan dilampirkan bila ada.",
      "Penggantian atau sanksi mengikuti ketentuan perusahaan yang berlaku.",
    ],
    roles: ["penerima laporan", "pelapor"],
    parties: (it, user) => [it, user],
  },
  ba_dispose: {
    title: "Berita acara penghapusan aset IT",
    lead: "Aset IT berikut dihapus dari daftar aset karena tidak dapat dipakai lagi:",
    rules: [
      "Data di media penyimpanan aset sudah dihapus atau media dimusnahkan.",
      "Aset tidak lagi dicatat sebagai aset aktif sejak tanggal ini.",
    ],
    roles: ["Departemen IT", "pemakai terakhir"],
    parties: (it, user) => [it, user],
  },
};

export async function generateBeritaAcaraPdf(input: BeritaAcaraPdfData): Promise<Uint8Array> {
  const data = sanitize(input);
  const doc = await PDFDocument.create();
  doc.setTitle(`${data.document.typeLabel} ${data.document.docNumber}`);
  const s = new Sheet(doc, await embedFonts(doc));
  s.addPage();

  const v = VARIANTS[data.document.typeKey] ?? { ...VARIANTS.bast, title: data.document.typeLabel, lead: "Aset IT yang dicatat dalam berita acara ini:", rules: [] };
  const asset = data.asset;
  const userName = data.recipient?.fullName || asset?.picName || null;
  const userDept = data.recipient?.department || asset?.picDepartment || null;
  const it: Party = { name: data.creator.fullName, dept: data.creator.department || "IT", caption: data.creator.department || "IT" };
  const user: Party = { name: userName ?? "", dept: userDept, caption: userDept ?? "" };
  const [first, second] = v.parties(it, user);

  drawHeader(s, {
    unit: data.unit,
    title: v.title,
    number: `No. ${data.document.docNumber}`,
    subtitle: "Dokumen ini dibuat dari aplikasi Jejak",
    qr: await embedQr(doc, data.document.docNumber),
    qrCaption: "Scan di app Jejak untuk upload hasil TTD",
  });

  s.paragraph([
    { text: "Pada hari ini " },
    { text: formatLongDate(data.event?.occurredAt || data.document.docDate), bold: true },
    { text: `, bertempat di ${asset?.location || data.unit.name}, kami yang bertanda tangan di bawah ini:` },
  ]);
  s.gap();

  // Parties: two bordered boxes side by side.
  const colGap = 16 * PX;
  const boxW = (CONTENT_WIDTH - colGap) / 2;
  const partyLines = (p: Party): Run[][] => [
    [{ text: "Nama: " }, { text: p.name || BLANK, bold: !!p.name }],
    [{ text: `NIK: ${BLANK}` }],
    [{ text: `Jabatan: ${BLANK}` }],
    [{ text: `Departemen: ${p.dept || BLANK}` }],
  ];
  const boxes: [string, Party][] = [
    [`Pihak pertama (${v.roles[0]})`, first],
    [`Pihak kedua (${v.roles[1]})`, second],
  ];
  const padY = 10 * PX;
  const padX = 12 * PX;
  const lineGap = 3 * PX;
  const measureBox = (p: Party) =>
    LEAD + partyLines(p).reduce((a, l) => a + lineGap + s.runs(l, 0, 0, boxW - padX * 2, { draw: false }), 0);
  const boxH = Math.max(...boxes.map(([, p]) => measureBox(p))) + padY * 2;
  boxes.forEach(([title, p], i) => {
    const x = PAD_X + i * (boxW + colGap);
    roundRect(s.page, x, s.y, boxW, boxH, 4 * PX, { border: COLOR_BORDER });
    let y = s.y - padY;
    s.text(title.toUpperCase(), x + padX, y, { font: s.f.bold, size: SIZE.h2 });
    y -= LEAD;
    for (const l of partyLines(p)) {
      y -= lineGap;
      y -= s.runs(l, x + padX, y, boxW - padX * 2);
    }
  });
  s.y -= boxH;
  s.gap();

  s.paragraph(v.lead);
  s.gap();

  const description: Run[] = [{ text: asset?.description || asset?.model || "—" }];
  if (asset?.category) description.push({ text: asset.category, color: COLOR_MUTED });
  table(
    s,
    [
      { header: "No", width: 24 * PX + 14 * PX },
      { header: "Nomor aset", fr: 1.25, mono: true },
      { header: "Deskripsi", fr: 1.1 },
      { header: "Merek & model", fr: 1 },
      { header: "Nomor seri", fr: 1, mono: true },
      { header: "Kondisi", fr: 0.6 },
      { header: "Kelengkapan", fr: 1.1 },
    ],
    asset
      ? [
          {
            cells: [
              "1",
              asset.assetNumber,
              description,
              asset.model || "—",
              asset.serialNumber || "—",
              asset.condition ? (CONDITION_LABEL[asset.condition] ?? asset.condition) : "—",
              asset.accessories || "—",
            ],
          },
        ]
      : [],
  );
  s.gap();

  if (data.event?.note || data.event?.ticketNo) {
    const runs: Run[] = [{ text: "Catatan: ", bold: true }, { text: data.event.note || "—" }];
    if (data.event.ticketNo) runs.push({ text: ` · Tiket ${data.event.ticketNo}` });
    s.paragraph(runs);
    s.gap();
  }

  if (v.rules.length) {
    s.heading("Ketentuan", undefined, v.rules.length * LEAD);
    v.rules.forEach((r, i) => {
      const num = `${i + 1}.`;
      s.text(num, PAD_X + 4 * PX, s.y);
      const h = s.runs([{ text: r }], PAD_X + 18 * PX, s.y, CONTENT_WIDTH - 18 * PX);
      s.y -= h + 3 * PX;
    });
    s.gap(GAP - 3 * PX);
  }

  s.paragraph("Demikian berita acara ini dibuat dalam keadaan sadar dan tanpa paksaan, untuk dipergunakan sebagaimana mestinya.");
  s.gap();

  // Signatures: three equal boxes.
  const signH = 150 * PX;
  s.ensure(signH);
  const signW = (CONTENT_WIDTH - colGap * 2) / 3;
  const named = (p: Party): Run[] => [{ text: p.name || `Nama: ${BLANK}` }];
  signBox(s, PAD_X, s.y, signW, { label: sentence(v.roles[0]), role: "Pihak pertama", name: named(first), sub: first.caption || " " });
  signBox(s, PAD_X + signW + colGap, s.y, signW, { label: sentence(v.roles[1]), role: "Pihak kedua", name: named(second), sub: second.caption || " " });
  signBox(s, PAD_X + (signW + colGap) * 2, s.y, signW, {
    label: "Mengetahui",
    role: data.document.typeKey === "ba_return" ? "Atasan pihak pertama" : "Atasan pihak kedua",
    name: [{ text: `Nama: ${BLANK}` }],
    sub: "Spv / Manager",
  });
  s.y -= signH;

  const note: Run[] = [{ text: `Dibuat dari aplikasi Jejak oleh ${shortName(data.creator.fullName)} · ${formatShort(data.document.createdAt || data.document.docDate)}` }];
  if (data.event?.id) note.push({ text: " · " }, { text: `ID cat. ${data.event.id.slice(0, 8)}`, mono: true, color: COLOR_MUTED });
  s.pages.forEach((p, i) => drawFooter(s, p, note, i + 1, s.pages.length));

  return doc.save();
}

const sentence = (t: string) => t[0].toUpperCase() + t.slice(1);
