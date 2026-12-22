import { inflateRawSync } from "node:zlib";

/** An .xlsx is a zip. 5,000 full rows are about 10 MB unpacked, so this leaves room without letting a small file fill the memory. */
const MAX_UNPACKED = 40 * 1024 * 1024;
const MAX_ENTRIES = 500;
/** Every row, cell and value is a tag, and each one costs the library far more memory than its text. 5,000 full rows have about 1.2 million. */
const MAX_TAGS = 1_600_000;
/** An import takes 5,000 rows; the rest is room for rows that are only formatted. */
const MAX_ROWS = 50_000;
const END = 0x06054b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;
const LT = 0x3c;

/**
 * Unpacks every entry once, stopping at the limits, before the Excel library loads the file into memory. The sizes written
 * in the file can't be trusted, so they are not used. Throws NOT_XLSX, or TOO_LARGE over the limit.
 */
export function checkUnpackedSize(data: ArrayBuffer) {
  const buf = Buffer.from(data);
  const bad = () => new Error("NOT_XLSX");
  let end = buf.length - 22;
  while (end >= 0 && buf.readUInt32LE(end) !== END) end--;
  if (end < 0) throw bad();

  const start = buf.readUInt32LE(end + 16);
  // Nothing may sit between the directory and its end record: the library would then look for the entries elsewhere.
  if (start + buf.readUInt32LE(end + 12) !== end) throw bad();

  let left = MAX_UNPACKED;
  let tags = MAX_TAGS;
  let rows = MAX_ROWS;
  const count = (part: Buffer) => {
    left -= part.length;
    for (let i = part.indexOf(LT); i >= 0; i = part.indexOf(LT, i + 1)) {
      if (--tags < 0) throw new Error("TOO_LARGE");
      if (part[i + 1] === 0x72 && part[i + 2] === 0x6f && part[i + 3] === 0x77 && --rows < 0) throw new Error("TOO_LARGE"); // "<row"
    }
  };
  let entries = 0;
  let at = start;
  while (at < end) {
    if (at + 46 > end || buf.readUInt32LE(at) !== CENTRAL) throw bad();
    if (++entries > MAX_ENTRIES) throw new Error("TOO_LARGE");
    const method = buf.readUInt16LE(at + 10);
    const packed = buf.readUInt32LE(at + 20);
    const local = buf.readUInt32LE(at + 42);
    if (local + 30 > start || buf.readUInt32LE(local) !== LOCAL) throw bad();
    const from = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    if (from + packed > start) throw bad();
    const entry = buf.subarray(from, from + packed);
    if (method === 0) count(entry);
    else if (method === 8) {
      let part: Buffer;
      try {
        part = inflateRawSync(entry, { maxOutputLength: Math.max(1, left) });
      } catch (e) {
        throw (e as { code?: string }).code === "ERR_BUFFER_TOO_LARGE" ? new Error("TOO_LARGE") : bad();
      }
      count(part);
    } else throw bad();
    if (left < 0) throw new Error("TOO_LARGE");
    at += 46 + buf.readUInt16LE(at + 28) + buf.readUInt16LE(at + 30) + buf.readUInt16LE(at + 32);
  }
}
