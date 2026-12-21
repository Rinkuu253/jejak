import { DomainError } from "./asset";

/** Seeded once when no checklist template exists. asset_group NULL = used for every asset group. */
export const DEFAULT_CHECKLIST = {
  name: "Laptop / PC standar",
  items: [
    ["Persiapan", "Pemakai diberi tahu, pekerjaan disimpan", null],
    ["Persiapan", "Backup data pemakai", null],
    ["Persiapan", "Akses admin siap", 3],
    ["Perangkat keras", "Pembersihan fisik", null],
    ["Perangkat keras", "Kipas dan suhu", null],
    ["Perangkat keras", "Kesehatan disk", 6],
    ["Perangkat keras", "Pemakaian RAM dan disk", 7],
    ["Perangkat keras", "Kesehatan baterai", 8],
    ["Perangkat keras", "Kabel, port, adaptor", null],
    ["Perangkat keras", "Layar dan keyboard", null],
    ["Software & OS", "Update Windows", 11],
    ["Software & OS", "Aplikasi standar terpasang", 12],
    ["Software & OS", "Antivirus aktif dan terbaru", 13],
    ["Software & OS", "Aplikasi startup yang tidak perlu", null],
    ["Software & OS", "Browser dan cache", null],
    ["Keamanan", "Firewall aktif", 16],
    ["Keamanan", "Enkripsi disk (BitLocker)", 17],
    ["Keamanan", "Akun admin lokal", 18],
    ["Keamanan", "Kunci layar dan password", 19],
    ["Jaringan", "Koneksi LAN / Wi-Fi", null],
    ["Jaringan", "Printer dan share drive", null],
    ["Jaringan", "Domain dan Group Policy", 22],
    ["Penutup", "Restart dan cek ulang", null],
    ["Penutup", "Tes fungsi bersama pemakai", null],
  ] as [string, string, number | null][],
};

export type PmResult = "ok" | "ng" | "na" | "check";

export interface DeviceReport {
  assetNumber: string | null;
  hostname: string | null;
  biosSerial: string | null;
  device: Record<string, string>;
  items: { key: number; result: PmResult; value: string | null }[];
}

const pick = (o: Record<string, unknown>, ...names: string[]) => {
  for (const [k, v] of Object.entries(o)) if (names.includes(k.toLowerCase().replace(/[^a-z]/g, ""))) return v;
  return undefined;
};
const text = (v: unknown) => (v === undefined || v === null || v === "" ? null : String(v).trim());

function result(v: unknown): PmResult {
  const s = String(v ?? "").trim().toLowerCase().replace(/[^a-z]/g, "");
  if (["ok", "pass", "passed", "baik", "good", "true", "yes"].includes(s)) return "ok";
  if (["ng", "fail", "failed", "masalah", "bad", "false", "no", "error"].includes(s)) return "ng";
  if (["na", "skip", "skipped", "notapplicable", "tidakberlaku"].includes(s)) return "na";
  return "check";
}

/**
 * Reads the PM Toolkit report.json. Tolerant about names and case:
 * { asset_number, hostname, bios_serial, device: {cpu, ram, …}, items: [{ No: 6, Result: "OK", Value: "SSD sehat" }] }
 */
export function parseDeviceReport(raw: unknown): DeviceReport {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new DomainError("Isi file hasil alat tidak dikenali");
  const o = raw as Record<string, unknown>;
  const list = pick(o, "items", "checks", "results", "checklist");
  if (!Array.isArray(list)) throw new DomainError("File hasil alat tidak berisi daftar item");
  const items: DeviceReport["items"] = [];
  for (const it of list) {
    if (!it || typeof it !== "object") continue;
    const r = it as Record<string, unknown>;
    const key = Number(pick(r, "no", "key", "item", "id", "number"));
    if (!Number.isInteger(key)) continue;
    items.push({ key, result: result(pick(r, "result", "status", "hasil")), value: text(pick(r, "value", "detail", "details", "nilai", "message")) });
  }
  const deviceRaw = pick(o, "device", "deviceinfo", "system", "spec");
  const device: Record<string, string> = {};
  if (deviceRaw && typeof deviceRaw === "object") {
    for (const [k, v] of Object.entries(deviceRaw as Record<string, unknown>)) {
      const t = text(v);
      if (t && t.length <= 200) device[k.toLowerCase()] = t;
    }
  }
  return {
    assetNumber: text(pick(o, "assetnumber", "asset", "nomoraset")),
    hostname: text(pick(o, "hostname", "computername", "host")),
    biosSerial: text(pick(o, "biosserial", "serial", "serialnumber")),
    device,
    items,
  };
}

/**
 * Next PM date: the schedule's due date (YYYY-MM-DD) plus the interval, not the day it was finished, so a yearly
 * campaign doesn't drift. Month ends clamp (31 Jan + 1 month = 28/29 Feb).
 */
export function nextDueDate(dueDate: string, intervalMonths: number) {
  const [y, m, d] = dueDate.slice(0, 10).split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1 + intervalMonths, 1));
  const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(d, lastDay));
  return first.toISOString().slice(0, 10);
}
