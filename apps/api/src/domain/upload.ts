const ascii = (b: Uint8Array, from: number, to: number) => String.fromCharCode(...b.subarray(from, to));

/** Type of a PDF or image by its first bytes, or null. The name and type a browser sends can say anything. */
export function sniffUpload(b: Uint8Array): { mime: string; ext: string } | null {
  // Some scanners put a few bytes before the PDF header; readers accept it within the first 1024.
  if (ascii(b, 0, 1024).includes("%PDF-")) return { mime: "application/pdf", ext: "pdf" };
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: "image/jpeg", ext: "jpg" };
  if (b[0] === 0x89 && ascii(b, 1, 8) === "PNG\r\n\x1a\n") return { mime: "image/png", ext: "png" };
  if (ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 12) === "WEBP") return { mime: "image/webp", ext: "webp" };
  if (ascii(b, 4, 8) === "ftyp" && /^(hei[cxms]|hev[cxms]|mif1|msf1)$/.test(ascii(b, 8, 12))) return { mime: "image/heic", ext: "heic" };
  return null;
}
