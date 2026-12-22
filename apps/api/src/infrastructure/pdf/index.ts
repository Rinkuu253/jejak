export * from "./types";
export type { AssetLabel } from "./labels";

// Loaded when a PDF is really made: pdf-lib and the QR library would slow every cold start of the API otherwise.
export const generateBeritaAcaraPdf: typeof import("./berita-acara").generateBeritaAcaraPdf = async (...args) =>
  (await import("./berita-acara")).generateBeritaAcaraPdf(...args);
export const generatePmReportPdf: typeof import("./pm-report").generatePmReportPdf = async (...args) =>
  (await import("./pm-report")).generatePmReportPdf(...args);
export const generateAssetLabelsPdf: typeof import("./labels").generateAssetLabelsPdf = async (...args) =>
  (await import("./labels")).generateAssetLabelsPdf(...args);
