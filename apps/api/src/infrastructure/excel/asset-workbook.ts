import type ExcelJS from "exceljs";
import { CONDITION_LABEL } from "../../domain/asset";
import { columnFor, MASTER_COLUMNS, STATE_COLUMNS, type ImportRow } from "../../domain/asset-import";
import { ASSET_CONDITIONS, CRITICALITIES } from "../../domain/values";
import { checkUnpackedSize } from "./zip-guard";

/** Loaded when an Excel file is really read or made: it would slow every cold start of the API otherwise. */
const exceljs = () => import("exceljs");

const SHEET = "Aset";
const GUIDE = "Petunjuk";
/** Export-only column; recognised on re-import and ignored. */
const STATUS_HEADER = "Status saat ini (abaikan)";
const LAST_ROW = 5001;

const COLUMNS = [...MASTER_COLUMNS, ...STATE_COLUMNS];
const MASTER_FILL = "FFE8EFFC"; // primary-soft
const STATE_FILL = "FFF0EAFD"; // accent-soft

const headerText = (c: (typeof COLUMNS)[number]) => ("required" in c && c.required ? `${c.header} *` : c.header);

/** Excel cells can hold numbers, dates, rich text, formulas, hyperlinks: flatten to trimmed text. */
function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : String(v);
  if (typeof v === "string") return v.trim();
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((t) => t.text).join("").trim();
    if ("result" in v) return cellText((v as ExcelJS.CellFormulaValue).result as ExcelJS.CellValue);
    if ("text" in v) return String((v as ExcelJS.CellHyperlinkValue).text).trim();
  }
  return "";
}

export async function readAssetWorkbook(data: ArrayBuffer): Promise<{ rows: ImportRow[]; unknownHeaders: string[] }> {
  checkUnpackedSize(data);
  const { default: ExcelJS } = await exceljs();
  const wb = new ExcelJS.Workbook();
  try {
    // Only the cell values matter. The library expands these parts cell by cell, so one range over a whole sheet would hang it.
    await wb.xlsx.load(data, { ignoreNodes: ["cols", "dataValidations", "mergeCells", "hyperlinks", "conditionalFormatting", "extLst"] } as object);
  } catch {
    throw new Error("NOT_XLSX");
  }
  const sheet = wb.getWorksheet(SHEET) ?? wb.worksheets.find((w) => w.name !== GUIDE);
  if (!sheet) return { rows: [], unknownHeaders: [] };

  // The header is the first of the top 5 rows that has a "Nomor Aset" column.
  let headerRow = 0;
  const map = new Map<number, ReturnType<typeof columnFor>>();
  const unknownHeaders: string[] = [];
  for (let r = 1; r <= Math.min(5, sheet.rowCount) && !headerRow; r++) {
    const row = sheet.getRow(r);
    const keys = new Map<number, ReturnType<typeof columnFor>>();
    row.eachCell((cell, col) => keys.set(col, columnFor(cellText(cell.value))));
    if ([...keys.values()].includes("asset_number")) {
      headerRow = r;
      row.eachCell((cell, col) => {
        const text = cellText(cell.value);
        const key = keys.get(col);
        if (key) map.set(col, key);
        else if (text && text !== STATUS_HEADER) unknownHeaders.push(text);
      });
    }
  }
  if (!headerRow) throw new Error("NO_HEADER");

  const rows: ImportRow[] = [];
  // eachRow skips rows that aren't in the file; counting up to the last one could mean a million of them.
  sheet.eachRow((row, r) => {
    if (r <= headerRow) return;
    const out: ImportRow = { row: r };
    let any = false;
    for (const [col, key] of map) {
      const text = cellText(row.getCell(col).value);
      if (key && text) {
        out[key] = text;
        any = true;
      }
    }
    if (any) rows.push(out);
  });
  return { rows, unknownHeaders };
}

/** Template (no rows) or export (current data). Both re-import cleanly. */
export async function buildAssetWorkbook(rows: Record<string, string | null>[], opts: { defaultUnitCode?: string; withStatus: boolean }) {
  const { default: ExcelJS } = await exceljs();
  const wb = new ExcelJS.Workbook();
  wb.creator = "Jejak";
  wb.created = new Date();

  const sheet = wb.addWorksheet(SHEET, { views: [{ state: "frozen", ySplit: 1, xSplit: 1 }] });
  const cols = [...COLUMNS.map((c) => ({ header: headerText(c), key: c.key as string, width: Math.max(14, c.header.length + 4) }))];
  if (opts.withStatus) cols.push({ header: STATUS_HEADER, key: "status", width: 24 });
  sheet.columns = cols;

  const header = sheet.getRow(1);
  header.height = 30;
  header.eachCell((cell, n) => {
    const isState = n > MASTER_COLUMNS.length && n <= COLUMNS.length;
    const isStatus = n > COLUMNS.length;
    cell.font = { bold: true, color: { argb: "FF161A2E" } };
    cell.alignment = { vertical: "middle", wrapText: true };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: isStatus ? "FFEEF0F6" : isState ? STATE_FILL : MASTER_FILL } };
    cell.border = { bottom: { style: "thin", color: { argb: "FF7A8099" } } };
    const def = COLUMNS[n - 1];
    if (def && "hint" in def && def.hint) cell.note = def.hint;
  });

  for (const r of rows) sheet.addRow(r);

  // Keep IDs as text so Excel doesn't turn "00123" into 123 or long numbers into 1.2E+12.
  for (const key of ["asset_number", "unit_code", "serial_number", "parent_asset_number", "fa_asset_number", "opm_number", "machine_device_sn", "fa_number"]) {
    sheet.getColumn(key).numFmt = "@";
  }
  const letter = (key: string) => sheet.getColumn(key).letter;
  // Range validation exists at runtime but is missing from exceljs' type definitions.
  const validations = (sheet as unknown as { dataValidations: { add(range: string, v: ExcelJS.DataValidation): void } }).dataValidations;
  const list = (key: string, values: readonly string[], prompt: string) =>
    validations.add(`${letter(key)}2:${letter(key)}${LAST_ROW}`, {
      type: "list",
      allowBlank: true,
      formulae: [`"${values.join(",")}"`],
      showErrorMessage: true,
      errorStyle: "warning",
      errorTitle: "Nilai tidak dikenal",
      error: prompt,
    });
  list("asset_criticality", CRITICALITIES, "Pilih Low, Medium, atau High.");
  list("condition", ASSET_CONDITIONS.map((c) => CONDITION_LABEL[c]), "Pilih salah satu kondisi dari daftar.");
  if (opts.defaultUnitCode && rows.length === 0) sheet.getCell(`${letter("unit_code")}2`).note = `Unit yang sedang dipilih: ${opts.defaultUnitCode}`;

  const guide = wb.addWorksheet(GUIDE);
  guide.columns = [
    { header: "Kolom", key: "col", width: 28 },
    { header: "Wajib", key: "req", width: 8 },
    { header: "Keterangan", key: "hint", width: 90 },
  ];
  guide.getRow(1).font = { bold: true };
  const rules = [
    "Isi data di sheet \"Aset\", satu baris per perangkat. Baris 1 adalah judul kolom; jangan diubah.",
    "Nomor aset sudah ada → data master-nya diperbarui. Nomor baru → aset baru dengan status Tersedia.",
    "Kolom ungu (pemakai, lokasi, kondisi, kelengkapan) hanya dipakai untuk aset baru dan tercatat di riwayat.",
    "Untuk aset yang sudah ada, ubah pemakai/lokasi/kondisi lewat menu Catat perubahan.",
    "Di aplikasi pilih \"Periksa file\" dulu: hasilnya ditampilkan tanpa menyimpan apa pun.",
  ];
  for (const r of rules) guide.addRow({ col: "•", hint: r });
  guide.addRow({});
  for (const c of COLUMNS) {
    guide.addRow({ col: c.header, req: "required" in c && c.required ? "Ya" : "", hint: ("hint" in c && c.hint) || "" });
  }
  guide.getColumn("hint").alignment = { wrapText: true };

  return (await wb.xlsx.writeBuffer()) as ArrayBuffer;
}
