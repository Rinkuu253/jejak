import QRCode from "qrcode";
import { type PDFDocument, type PDFFont, type PDFImage, type PDFPage, rgb, StandardFonts } from "pdf-lib";

/*
 * Drawing kit for the paper documents. Sizes follow the PdfBAST / PdfPM1 / PdfPM2 design boards, which are
 * drawn at 794×1123 px (A4 at 96 dpi): 1 px there = 0.75 pt here.
 */
export const PX = 0.75;
export const A4_WIDTH = 595.28;
export const A4_HEIGHT = 841.89;
export const PAD_TOP = 44 * PX;
export const PAD_X = 52 * PX;
export const PAD_BOTTOM = 40 * PX;
export const CONTENT_WIDTH = A4_WIDTH - PAD_X * 2;
/** Vertical gap between blocks (`gap:14px`). */
export const GAP = 14 * PX;

export const COLOR_PRIMARY = rgb(0x1d / 255, 0x5b / 255, 0xd6 / 255);
export const COLOR_INK = rgb(0x14 / 255, 0x16 / 255, 0x1f / 255);
export const COLOR_MUTED = rgb(0x4a / 255, 0x4f / 255, 0x63 / 255);
export const COLOR_BORDER = rgb(0x9a / 255, 0x9f / 255, 0xb3 / 255);
export const COLOR_RULE = rgb(0xd3 / 255, 0xd6 / 255, 0xe2 / 255);
export const COLOR_TH = rgb(0xee / 255, 0xf1 / 255, 0xfb / 255);
export const COLOR_SUBTLE = rgb(0xf5 / 255, 0xf6 / 255, 0xfa / 255);
export const COLOR_WHITE = rgb(1, 1, 1);
type Color = typeof COLOR_INK;

export const SIZE = { body: 12 * PX, h1: 17 * PX, h2: 12.5 * PX, brand: 14 * PX, number: 13 * PX };
export const LEAD = 17 * PX;

export interface Fonts { reg: PDFFont; bold: PDFFont; mono: PDFFont; monoBold: PDFFont }
export async function embedFonts(doc: PDFDocument): Promise<Fonts> {
  const [reg, bold, mono, monoBold] = await Promise.all([
    doc.embedFont(StandardFonts.Helvetica),
    doc.embedFont(StandardFonts.HelveticaBold),
    doc.embedFont(StandardFonts.Courier),
    doc.embedFont(StandardFonts.CourierBold),
  ]);
  return { reg, bold, mono, monoBold };
}

export async function embedQr(doc: PDFDocument, text: string): Promise<PDFImage | null> {
  try {
    const buf = await QRCode.toBuffer(text, { width: 240, margin: 0, color: { dark: "#14161f", light: "#ffffff" } });
    return await doc.embedPng(new Uint8Array(buf));
  } catch {
    return null;
  }
}

export function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = (text ?? "").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (!words.length) return [""];
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    const test = current ? `${current} ${w}` : w;
    if (font.widthOfTextAtSize(test, size) <= maxWidth || !current) current = test;
    else {
      lines.push(current);
      current = w;
    }
  }
  lines.push(current);
  // A single word longer than the box: cut it by characters.
  return lines.flatMap((l) => (font.widthOfTextAtSize(l, size) <= maxWidth ? [l] : splitChars(l, font, size, maxWidth)));
}
function splitChars(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const out: string[] = [];
  let cur = "";
  for (const ch of text) {
    if (cur && font.widthOfTextAtSize(cur + ch, size) > maxWidth) {
      out.push(cur);
      cur = ch;
    } else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}

/** Rectangle with rounded corners; `top` is the upper edge in PDF coordinates. */
export function roundRect(page: PDFPage, x: number, top: number, w: number, h: number, r: number, o: { fill?: Color; border?: Color; width?: number }) {
  const path = `M ${r} 0 H ${w - r} Q ${w} 0 ${w} ${r} V ${h - r} Q ${w} ${h} ${w - r} ${h} H ${r} Q 0 ${h} 0 ${h - r} V ${r} Q 0 0 ${r} 0 Z`;
  page.drawSvgPath(path, { x, y: top, color: o.fill, borderColor: o.border, borderWidth: o.border ? (o.width ?? PX) : 0 });
}

/** A run of text inside a paragraph. */
export interface Run { text: string; bold?: boolean; mono?: boolean; color?: Color }
const runFont = (f: Fonts, r: Run) => (r.mono ? (r.bold ? f.monoBold : f.mono) : r.bold ? f.bold : f.reg);

/** One page being filled from top to bottom. `y` is the top of the next block. */
export class Sheet {
  pages: PDFPage[] = [];
  page!: PDFPage;
  y = 0;
  /** Lowest y content may reach; the footer lives below it. */
  floor = PAD_BOTTOM + 30;
  /** Draws the running header on every page after the first. */
  onNewPage: (s: Sheet) => void = () => {};

  constructor(
    readonly doc: PDFDocument,
    readonly f: Fonts,
  ) {}

  addPage(continued = false) {
    this.page = this.doc.addPage([A4_WIDTH, A4_HEIGHT]);
    this.pages.push(this.page);
    this.y = A4_HEIGHT - PAD_TOP;
    if (continued) this.onNewPage(this);
  }

  /** Starts a new page when `h` points of content won't fit. */
  ensure(h: number) {
    if (this.y - h < this.floor) this.addPage(true);
  }

  gap(h = GAP) {
    this.y -= h;
  }

  /** Text whose `top` is the top of its line box (CSS-like), so callers never think about baselines. */
  text(t: string, x: number, top: number, o: { font?: PDFFont; size?: number; color?: Color; lead?: number } = {}) {
    const size = o.size ?? SIZE.body;
    const lead = o.lead ?? LEAD;
    const font = o.font ?? this.f.reg;
    // Helvetica cap height ≈ 0.72em; centre it in the line box.
    const baseline = top - (lead + size * 0.72) / 2;
    this.page.drawText(t, { x, y: baseline, size, font, color: o.color ?? COLOR_INK });
  }

  width(t: string, font: PDFFont = this.f.reg, size = SIZE.body) {
    return font.widthOfTextAtSize(t, size);
  }

  /** Wraps mixed bold/regular runs across lines; returns the height used. */
  runs(runs: Run[], x: number, top: number, maxW: number, o: { size?: number; lead?: number; draw?: boolean } = {}): number {
    const size = o.size ?? SIZE.body;
    const lead = o.lead ?? LEAD;
    const words: { w: string; run: Run }[] = [];
    for (const r of runs) {
      const parts = r.text.split(/(\s+)/);
      for (const p of parts) if (p) words.push({ w: p, run: r });
    }
    let lineX = 0;
    let line = 0;
    let space = false;
    // Consecutive words of the same run on one line are drawn as one string (better spacing and copy/paste).
    const placed: { w: string; run: Run; x: number; line: number }[] = [];
    for (const { w, run } of words) {
      const font = runFont(this.f, run);
      if (/^\s+$/.test(w)) {
        space = lineX > 0;
        continue;
      }
      const sp = space ? font.widthOfTextAtSize(" ", size) : 0;
      const ww = font.widthOfTextAtSize(w, size);
      if (lineX > 0 && lineX + sp + ww > maxW) {
        line++;
        lineX = 0;
        placed.push({ w, run, x: 0, line });
        lineX = ww;
      } else {
        const last = placed[placed.length - 1];
        if (last && last.run === run && last.line === line) last.w += (space ? " " : "") + w;
        else placed.push({ w: (space ? " " : "") + w, run, x: lineX, line });
        lineX += sp + ww;
      }
      space = false;
    }
    if (o.draw !== false) {
      for (const p of placed) {
        this.text(p.w, x + p.x, top - p.line * lead, { font: runFont(this.f, p.run), size, lead, color: p.run.color });
      }
    }
    return (line + 1) * lead;
  }

  /** Full-width paragraph at the cursor. */
  paragraph(runs: Run[] | string, o: { size?: number; color?: Color } = {}) {
    const rs = typeof runs === "string" ? [{ text: runs, color: o.color }] : runs;
    const h = this.runs(rs, PAD_X, this.y, CONTENT_WIDTH, { size: o.size, draw: false });
    this.ensure(h);
    this.runs(rs, PAD_X, this.y, CONTENT_WIDTH, { size: o.size });
    this.y -= h;
  }

  /** Section heading: semibold, uppercase, with an optional quiet suffix in sentence case. */
  heading(title: string, suffix?: string, keepWith = 60) {
    this.ensure(LEAD + keepWith);
    this.text(title.toUpperCase(), PAD_X, this.y, { font: this.f.bold, size: SIZE.h2 });
    if (suffix) {
      const w = this.width(title.toUpperCase(), this.f.bold, SIZE.h2);
      this.text(` · ${suffix}`, PAD_X + w, this.y, { size: SIZE.h2, color: COLOR_MUTED });
    }
    this.y -= LEAD + 6 * PX;
  }
}

/* ------------------------------------------------------------------ tables */

/** A cell is a stack of lines; each line wraps on its own. */
export type Cell = string | Run | Run[] | (string | Run)[];
/** `width` is fixed points; `fr` shares what is left, like CSS `fr`. */
export interface Column { header: string; width?: number; fr?: number; mono?: boolean }
export type Row = { cells: Cell[] } | { group: string };

function cellLines(c: Cell): Run[] {
  if (typeof c === "string") return [{ text: c }];
  if (!Array.isArray(c)) return [c];
  return c.map((x) => (typeof x === "string" ? { text: x } : x));
}

/**
 * Bordered table (`.pdf table`).
 * Rows split across pages and the header repeats.
 */
export function table(s: Sheet, cols: Column[], rows: Row[], o: { tight?: boolean } = {}) {
  const padY = (o.tight ? 2 : 5) * PX;
  const padX = (o.tight ? 6 : 7) * PX;
  const lead = o.tight ? 14 * PX : LEAD;
  const size = SIZE.body;
  // Mono columns never wrap (`td.mono{white-space:nowrap}`): size them to their longest value.
  cols = cols.map((c, i) => {
    if (!c.mono || c.width !== undefined) return c;
    const texts = rows.flatMap((r) => ("cells" in r ? cellLines(r.cells[i]).map((x) => x.text) : []));
    const w = Math.max(s.width(c.header, s.f.bold, size), ...texts.map((t) => s.width(t, s.f.mono, size)));
    return { ...c, width: Math.min(w + padX * 2 + 1, CONTENT_WIDTH * 0.3) };
  });
  const fixed = cols.reduce((a, c) => a + (c.width ?? 0), 0);
  const frTotal = cols.reduce((a, c) => a + (c.width === undefined ? (c.fr ?? 1) : 0), 0) || 1;
  const widths = cols.map((c) => c.width ?? ((CONTENT_WIDTH - fixed) * (c.fr ?? 1)) / frTotal);
  const xs = widths.map((_, i) => PAD_X + widths.slice(0, i).reduce((a, b) => a + b, 0));

  const measure = (cells: Cell[]) =>
    cells.map((c, i) => {
      const inner = widths[i] - padX * 2;
      return cellLines(c).flatMap((r) => {
        const font = runFont(s.f, { ...r, mono: r.mono ?? cols[i].mono });
        return wrapText(r.text, font, size, inner).map((t) => ({ ...r, text: t, font }));
      });
    });

  const hLine = (y: number) => s.page.drawLine({ start: { x: PAD_X, y }, end: { x: PAD_X + CONTENT_WIDTH, y }, thickness: PX, color: COLOR_BORDER });
  const vLines = (top: number, h: number, all = true) => {
    const at = all ? [...xs, PAD_X + CONTENT_WIDTH] : [PAD_X, PAD_X + CONTENT_WIDTH];
    for (const x of at) s.page.drawLine({ start: { x, y: top }, end: { x, y: top - h }, thickness: PX, color: COLOR_BORDER });
  };

  const drawRow = (lines: ReturnType<typeof measure>, bg?: Color, bold = false) => {
    const h = Math.max(...lines.map((l) => l.length)) * lead + padY * 2;
    const top = s.y;
    if (bg) s.page.drawRectangle({ x: PAD_X, y: top - h, width: CONTENT_WIDTH, height: h, color: bg });
    lines.forEach((ls, i) =>
      ls.forEach((l, n) =>
        s.text(l.text, xs[i] + padX, top - padY - n * lead, { font: bold ? s.f.bold : l.font, size, lead, color: l.color }),
      ),
    );
    hLine(top);
    hLine(top - h);
    vLines(top, h);
    s.y -= h;
  };

  const header = () => drawRow(measure(cols.map((c) => c.header)), COLOR_TH, true);
  const headerH = lead + padY * 2;

  s.ensure(headerH + lead + padY * 2);
  header();
  for (const row of rows) {
    if ("group" in row) {
      const h = lead + padY * 2;
      // Keep a group label with at least its first row.
      if (s.y - h * 2 < s.floor) {
        s.addPage(true);
        header();
      }
      const top = s.y;
      s.page.drawRectangle({ x: PAD_X, y: top - h, width: CONTENT_WIDTH, height: h, color: COLOR_SUBTLE });
      s.text(row.group, PAD_X + padX, top - padY, { font: s.f.bold, size, lead });
      hLine(top);
      hLine(top - h);
      vLines(top, h, false);
      s.y -= h;
      continue;
    }
    const lines = measure(row.cells);
    const h = Math.max(...lines.map((l) => l.length)) * lead + padY * 2;
    if (s.y - h < s.floor) {
      s.addPage(true);
      header();
    }
    drawRow(lines);
  }
}

/** Key/value grid (`.grid`): grey key cells, hairline between rows, one outer border. */
export function kvGrid(s: Sheet, pairs: [string, Cell][], keyW = 150 * PX, perRow = 2) {
  const padY = 4 * PX;
  const padX = 8 * PX;
  const valW = (CONTENT_WIDTH - keyW * perRow) / perRow;
  const rows: [string, Cell][][] = [];
  for (let i = 0; i < pairs.length; i += perRow) rows.push(pairs.slice(i, i + perRow));

  const measured = rows.map((r) => {
    const cells = r.map(([k, v]) => ({
      k: wrapText(k, s.f.reg, SIZE.body, keyW - padX * 2),
      v: cellLines(v).flatMap((run) => {
        const font = runFont(s.f, run);
        return wrapText(run.text, font, SIZE.body, valW - padX * 2).map((t) => ({ ...run, text: t, font }));
      }),
    }));
    const h = Math.max(...cells.map((c) => Math.max(c.k.length, c.v.length))) * LEAD + padY * 2;
    return { cells, h };
  });
  const total = measured.reduce((a, m) => a + m.h, 0);
  s.ensure(Math.min(total, 200));

  let top = s.y;
  let segTop = top;
  const border = (from: number, to: number) => {
    s.page.drawRectangle({ x: PAD_X, y: to, width: CONTENT_WIDTH, height: from - to, borderColor: COLOR_BORDER, borderWidth: PX });
  };
  measured.forEach((m, ri) => {
    if (top - m.h < s.floor) {
      border(segTop, top);
      s.addPage(true);
      top = segTop = s.y;
    }
    m.cells.forEach((c, ci) => {
      const kx = PAD_X + ci * (keyW + valW);
      s.page.drawRectangle({ x: kx, y: top - m.h, width: keyW, height: m.h, color: COLOR_SUBTLE });
      c.k.forEach((t, n) => s.text(t, kx + padX, top - padY - n * LEAD, { color: COLOR_MUTED }));
      c.v.forEach((l, n) => s.text(l.text, kx + keyW + padX, top - padY - n * LEAD, { font: l.font, color: l.color }));
    });
    if (ri < measured.length - 1) {
      s.page.drawLine({ start: { x: PAD_X, y: top - m.h }, end: { x: PAD_X + CONTENT_WIDTH, y: top - m.h }, thickness: PX, color: COLOR_RULE });
    }
    top -= m.h;
  });
  border(segTop, top);
  s.y = top;
}

/** Signature box (`.sbox`): label and role on top, name under a rule at the bottom. */
export function signBox(
  s: Sheet,
  x: number,
  top: number,
  w: number,
  o: { label: string; role?: string; name: Run[]; sub?: string; height?: number },
) {
  const h = o.height ?? 150 * PX;
  const padX = 10 * PX;
  const padY = 8 * PX;
  roundRect(s.page, x, top, w, h, 4 * PX, { border: COLOR_BORDER });
  s.text(o.label, x + padX, top - padY, { color: COLOR_MUTED });
  if (o.role) s.text(o.role, x + padX, top - padY - LEAD - 4 * PX, { font: s.f.bold });
  const inner = w - padX * 2;
  const nameH = s.runs(o.name, x + padX, 0, inner, { draw: false });
  const subLines = o.sub ? wrapText(o.sub, s.f.reg, SIZE.body, inner) : [];
  const blockH = nameH + subLines.length * LEAD;
  const lineY = top - h + padY + blockH + 4 * PX;
  s.page.drawLine({ start: { x: x + padX, y: lineY }, end: { x: x + w - padX, y: lineY }, thickness: PX, color: COLOR_INK });
  s.runs(o.name, x + padX, lineY - 4 * PX, inner);
  subLines.forEach((t, n) => s.text(t, x + padX, lineY - 4 * PX - nameH - n * LEAD, { color: COLOR_MUTED }));
}

/** Square check box (`.box`), ticked or empty, with a label after it. Returns the width used. */
export function checkBox(s: Sheet, x: number, top: number, checked: boolean, label: string): number {
  const b = 12 * PX;
  const y = top - (LEAD - b) / 2;
  s.page.drawRectangle({ x, y: y - b, width: b, height: b, borderColor: COLOR_INK, borderWidth: 1.3 * PX });
  if (checked) {
    s.page.drawSvgPath(`M ${b * 0.2} ${b * 0.52} L ${b * 0.42} ${b * 0.74} L ${b * 0.8} ${b * 0.26}`, {
      x,
      y,
      borderColor: COLOR_INK,
      borderWidth: 1.4,
    });
  }
  s.text(label, x + b + 4 * PX, top);
  return b + 4 * PX + s.width(label);
}

/* ------------------------------------------------------------------ header & footer */

/** Unit mark: blue rounded square with the unit code, then unit name and department. */
function brand(s: Sheet, top: number, unit: { name: string; code: string }, lines: [string, string, boolean?]): number {
  const logo = 40 * PX;
  roundRect(s.page, PAD_X, top, logo, logo, 8 * PX, { fill: COLOR_PRIMARY });
  const code = unit.code.slice(0, 4).toUpperCase();
  const cs = code.length > 3 ? 11 * PX : 14 * PX;
  const cw = s.width(code, s.f.bold, cs);
  s.page.drawText(code, { x: PAD_X + (logo - cw) / 2, y: top - logo / 2 - cs * 0.36, size: cs, font: s.f.bold, color: COLOR_WHITE });
  const tx = PAD_X + logo + 12 * PX;
  const textTop = top - (logo - 19 * PX - LEAD) / 2;
  s.text(lines[0], tx, textTop, { font: s.f.bold, size: SIZE.brand, lead: 19 * PX });
  s.text(lines[1], tx, textTop - 19 * PX, { font: lines[2] ? s.f.mono : s.f.reg, color: COLOR_MUTED });
  return logo + 12 * PX + Math.max(s.width(lines[0], s.f.bold, SIZE.brand), s.width(lines[1], lines[2] ? s.f.mono : s.f.reg));
}

/** Header of a first page: unit mark, centred title block, QR with a caption. */
export function drawHeader(
  s: Sheet,
  o: { unit: { name: string; code: string }; title: string; number: string; numberMono?: boolean; subtitle: string; qr: PDFImage | null; qrCaption: string },
) {
  const top = s.y;
  const qrSize = 76 * PX;
  const capW = 150 * PX;
  const brandW = brand(s, top, o.unit, [o.unit.name, "Departemen IT"]);

  // QR column, right aligned.
  const capLines = wrapText(o.qrCaption, s.f.reg, SIZE.body, capW);
  const capLead = 14 * PX;
  const colW = Math.max(qrSize, ...capLines.map((l) => s.width(l)));
  const colX = PAD_X + CONTENT_WIDTH - colW;
  if (o.qr) s.page.drawImage(o.qr, { x: colX + (colW - qrSize) / 2, y: top - qrSize, width: qrSize, height: qrSize });
  capLines.forEach((l, n) =>
    s.text(l, colX + (colW - s.width(l)) / 2, top - qrSize - 4 * PX - n * capLead, { color: COLOR_MUTED, lead: capLead }),
  );
  const qrH = qrSize + 4 * PX + capLines.length * capLead;

  // Title block centred in the space between brand and QR.
  const left = PAD_X + brandW + 16 * PX;
  const right = colX - 16 * PX;
  const mid = (left + right) / 2;
  let y = top - 2 * PX;
  const center = (t: string, font: PDFFont, size: number, lead: number, color = COLOR_INK) => {
    for (const l of wrapText(t, font, size, right - left)) {
      s.text(l, mid - s.width(l, font, size) / 2, y, { font, size, lead, color });
      y -= lead;
    }
    y -= 3 * PX;
  };
  center(o.title.toUpperCase(), s.f.bold, SIZE.h1, 22 * PX);
  center(o.number, o.numberMono === false ? s.f.bold : s.f.monoBold, SIZE.number, LEAD);
  center(o.subtitle, s.f.reg, SIZE.body, LEAD, COLOR_MUTED);

  const bottom = Math.min(top - qrH, y + 3 * PX, top - 40 * PX) - 12 * PX;
  s.page.drawLine({ start: { x: PAD_X, y: bottom }, end: { x: PAD_X + CONTENT_WIDTH, y: bottom }, thickness: 2 * PX, color: COLOR_PRIMARY });
  s.y = bottom - GAP;
}

/** Header of a continuation page: unit mark with the report title and number, small QR. */
export function drawRunningHeader(s: Sheet, o: { unit: { name: string; code: string }; title: string; ref: string; qr: PDFImage | null }) {
  const top = s.y;
  const qrSize = 56 * PX;
  const logo = 40 * PX;
  const h = Math.max(qrSize, logo);
  brand(s, top - (h - logo) / 2, o.unit, [o.title, o.ref, true]);
  if (o.qr) s.page.drawImage(o.qr, { x: PAD_X + CONTENT_WIDTH - qrSize, y: top - qrSize, width: qrSize, height: qrSize });
  const bottom = top - h - 12 * PX;
  s.page.drawLine({ start: { x: PAD_X, y: bottom }, end: { x: PAD_X + CONTENT_WIDTH, y: bottom }, thickness: 2 * PX, color: COLOR_PRIMARY });
  s.y = bottom - GAP;
}

/** Footer (`.foot`): note on the left, page count on the right, hairline above. */
export function drawFooter(s: Sheet, page: PDFPage, note: Run[], pageNum: number, total: number) {
  const top = PAD_BOTTOM + LEAD;
  const lineY = top + 8 * PX;
  page.drawLine({ start: { x: PAD_X, y: lineY }, end: { x: PAD_X + CONTENT_WIDTH, y: lineY }, thickness: PX, color: COLOR_RULE });
  const count = `Halaman ${pageNum} dari ${total}`;
  const cw = s.width(count);
  const prev = s.page;
  s.page = page;
  s.runs(note.map((r) => ({ ...r, color: r.color ?? COLOR_MUTED })), PAD_X, top, CONTENT_WIDTH - cw - 16 * PX);
  s.text(count, PAD_X + CONTENT_WIDTH - cw, top, { color: COLOR_MUTED });
  const credit = "Created with SatuInti";
  s.text(credit, PAD_X + (CONTENT_WIDTH - s.width(credit, s.f.reg, 8)) / 2, top - LEAD, { size: 8, color: COLOR_MUTED });
  s.page = prev;
}

/* ------------------------------------------------------------------ text helpers */

// Standard Helvetica only encodes WinAnsi; anything else (→, ✓, emoji, CJK) would make pdf-lib throw.
const WIN_ANSI_EXTRA = new Set("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ");
const REPLACE: Record<string, string> = { "→": "->", "←": "<-", "⇒": "=>", "✓": "v", "✔": "v", "✗": "x", "✘": "x", "≥": ">=", "≤": "<=", "×": "x", "\n": " ", "\r": " ", "\t": " " };
export function winAnsi(text: string): string {
  let out = "";
  for (const ch of text.normalize("NFC")) {
    const c = ch.codePointAt(0)!;
    if ((c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff) || WIN_ANSI_EXTRA.has(ch)) out += ch;
    else if (REPLACE[ch]) out += REPLACE[ch];
    else {
      // "ă" → "a"; anything still outside ASCII becomes "?".
      const base = ch.normalize("NFKD").replace(/[̀-ͯ]/g, "");
      out += /^[\x20-\x7e]+$/.test(base) ? base : "?";
    }
  }
  return out;
}

/** Applies winAnsi to every string in the PDF input, so no field can break rendering. Binary data is left alone. */
export function sanitize<T>(v: T): T {
  if (typeof v === "string") return winAnsi(v) as T;
  if (Array.isArray(v)) return v.map(sanitize) as T;
  if (v && typeof v === "object" && !(v instanceof Date) && !ArrayBuffer.isView(v)) {
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, sanitize(x)])) as T;
  }
  return v;
}

const MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const DAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const pad = (n: number) => String(n).padStart(2, "0");

/** Wall-clock parts in Asia/Jakarta (UTC+7, no DST). */
function jakarta(value: string | null | undefined): Date | null {
  if (!value) return null;
  const d = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00+07:00`) : new Date(value);
  return Number.isNaN(d.getTime()) ? null : new Date(d.getTime() + 7 * 3600_000);
}
/** "6 November 2026" */
export function formatDocDate(value: string | null | undefined): string {
  const j = jakarta(value);
  return j ? `${j.getUTCDate()} ${MONTHS[j.getUTCMonth()]} ${j.getUTCFullYear()}` : value || "—";
}
/** "Senin, 2 November 2026" */
export function formatLongDate(value: string | null | undefined): string {
  const j = jakarta(value);
  return j ? `${DAYS[j.getUTCDay()]}, ${formatDocDate(value)}` : value || "—";
}
/** "2 Nov 2026 14:21" (time left out for a plain date) */
export function formatShort(value: string | null | undefined, withTime = true): string {
  const j = jakarta(value);
  if (!j) return value || "—";
  const date = `${j.getUTCDate()} ${MONTHS[j.getUTCMonth()].slice(0, 3)} ${j.getUTCFullYear()}`;
  return withTime ? `${date} ${pad(j.getUTCHours())}:${pad(j.getUTCMinutes())}` : date;
}
/** "Rab, 13 Jan 2027 · 09:00" */
export function formatSlot(value: string | null | undefined): string {
  const j = jakarta(value);
  if (!j) return "—";
  return `${DAYS[j.getUTCDay()].slice(0, 3)}, ${formatShort(value, false)} · ${formatTime(value)}`;
}
/** "09:05" */
export function formatTime(value: string | null | undefined): string {
  const j = jakarta(value);
  return j ? `${pad(j.getUTCHours())}:${pad(j.getUTCMinutes())}` : "—";
}

/** "Dimas Mahendra" → "Dimas M." */
export const shortName = (name: string) => {
  const [first, second] = name.trim().split(/\s+/);
  return second ? `${first} ${second[0]}.` : first;
};

export const CONDITION_LABEL: Record<string, string> = { new: "Baru", good: "Baik", minor_damage: "Rusak ringan", major_damage: "Rusak berat" };
export const PM_CONDITION_LABEL: Record<string, string> = { good: "Baik", fair: "Cukup, ada catatan", poor: "Buruk, perlu tindakan" };
export const FOLLOW_UP_LABEL: Record<string, string> = { replace_part: "Usulan ganti part", handled: "Sudah ditangani", monitor: "Pantau di PM berikutnya" };
export const RESULT_LABEL: Record<string, string> = { ok: "Baik", ng: "Bermasalah", na: "Tidak berlaku", check: "Perlu dicek" };
export const AGREED_VIA_LABEL: Record<string, string> = { whatsapp: "WhatsApp", phone: "Telepon", email: "Email", in_person: "Bertemu langsung", other: "Lainnya" };
export const REQUESTER_LABEL: Record<string, string> = { user: "diminta pemakai", it: "diminta tim IT", no_show: "pemakai tidak ada di tempat" };
/** Master spec keys worth printing (make/model are already on their own row). */
export const SPEC_LABEL: Record<string, string> = {
  machine_device_type: "Jenis",
  machine_device_sn: "SN pabrik",
  capacity: "Kapasitas",
  manufacturer_year: "Tahun produksi",
  start_using_year: "Mulai dipakai",
  room_location: "Ruangan",
};
