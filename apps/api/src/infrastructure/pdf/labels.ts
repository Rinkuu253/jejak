import { PDFDocument, type PDFPage } from "pdf-lib";
import {
  A4_HEIGHT,
  A4_WIDTH,
  COLOR_INK,
  COLOR_MUTED,
  COLOR_PRIMARY,
  COLOR_RULE,
  embedFonts,
  embedQr,
  PX,
  roundRect,
  sanitize,
  wrapText,
} from "./layout";

/*
 * Asset stickers on A4, 3 × 8 per sheet, 63.5 × 33.9 mm each (the common Avery L7160 layout).
 * The QR encodes the asset number only: scanning it opens /assets/<number> in the web app.
 */
const LABEL_W = 63.5 * (72 / 25.4);
const LABEL_H = 33.9 * (72 / 25.4);
const COLS = 3;
const ROWS = 8;
const GAP_X = 2.5 * (72 / 25.4);
const LEFT = (A4_WIDTH - (COLS * LABEL_W + (COLS - 1) * GAP_X)) / 2;
const TOP = (A4_HEIGHT - ROWS * LABEL_H) / 2;

export interface AssetLabel {
  assetNumber: string;
  unitName: string;
  description?: string | null;
  model?: string | null;
  serialNumber?: string | null;
}

export async function generateAssetLabelsPdf(input: AssetLabel[]): Promise<Uint8Array> {
  const labels = sanitize(input);
  const doc = await PDFDocument.create();
  doc.setTitle("Label aset Jejak");
  const f = await embedFonts(doc);
  let page: PDFPage | null = null;

  for (let i = 0; i < labels.length; i++) {
    const slot = i % (COLS * ROWS);
    if (slot === 0) page = doc.addPage([A4_WIDTH, A4_HEIGHT]);
    const col = slot % COLS;
    const row = Math.floor(slot / COLS);
    const x = LEFT + col * (LABEL_W + GAP_X);
    const top = A4_HEIGHT - TOP - row * LABEL_H;
    const l = labels[i];
    const pad = 6 * PX * 2;

    // Light guide line for cutting; printers ignore it on most stickers.
    page!.drawRectangle({ x, y: top - LABEL_H, width: LABEL_W, height: LABEL_H, borderColor: COLOR_RULE, borderWidth: 0.25 });

    const qr = await embedQr(doc, l.assetNumber);
    const qrSize = LABEL_H - pad;
    if (qr) page!.drawImage(qr, { x: x + pad / 2, y: top - pad / 2 - qrSize, width: qrSize, height: qrSize });

    const tx = x + pad / 2 + qrSize + 6;
    const tw = LABEL_W - (tx - x) - 6;
    let y = top - 9;
    const line = (text: string, font: typeof f.reg, size: number, color = COLOR_INK, lead = size + 2) => {
      page!.drawText(text, { x: tx, y: y - size, size, font, color });
      y -= lead;
    };

    // Brand mark and unit name.
    roundRect(page!, tx, y - 2, 9, 9, 2, { fill: COLOR_PRIMARY });
    page!.drawText(l.unitName.slice(0, 40), { x: tx + 13, y: y - 7.5, size: 6, font: f.bold, color: COLOR_MUTED });
    y -= 13;

    // Asset number, the thing people read off the sticker.
    const numSize = fit(l.assetNumber, f.monoBold, 11, tw);
    line(l.assetNumber, f.monoBold, numSize, COLOR_INK, numSize + 4);

    const desc = [l.model, l.description].filter(Boolean).join(" · ") || "—";
    for (const t of wrapText(desc, f.reg, 6.5, tw).slice(0, 2)) line(t, f.reg, 6.5, COLOR_INK, 8);
    if (l.serialNumber) line(`S/N ${l.serialNumber}`, f.mono, 6, COLOR_MUTED, 8);

    page!.drawText("Scan untuk riwayat aset", { x: tx, y: top - LABEL_H + 6, size: 5.5, font: f.reg, color: COLOR_MUTED });
  }

  if (!labels.length) doc.addPage([A4_WIDTH, A4_HEIGHT]);
  return doc.save();
}

/** Largest size up to `max` at which `text` fits `width`, never below 7 pt. */
function fit(text: string, font: { widthOfTextAtSize(t: string, s: number): number }, max: number, width: number) {
  let size = max;
  while (size > 7 && font.widthOfTextAtSize(text, size) > width) size -= 0.5;
  return size;
}
