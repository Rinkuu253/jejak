import { DEVICE_INFO_LABEL } from "./labels";

export interface DeviceField { key: string; label: string; lines: string[] }
export interface DeviceGroup { title: string; fields: DeviceField[] }

/** Fields per group in display order. "x_N" also takes numbered ones: net_1, net_2, battery_2, … */
const GROUPS: [string, string[]][] = [
  ["Perangkat", ["model", "computer_name", "serial", "bios_serial", "bios_version", "cpu", "ram", "ram_gb"]],
  ["Penyimpanan & baterai", ["storage", "drive_sistem", "disk_sistem_gb", "battery", "battery_serial", "battery_N", "battery_serial_N"]],
  ["Sistem & lisensi", ["os", "windows_license", "windows_license_N", "office_installed", "office_license", "office_license_N"]],
  ["Jaringan", ["domain", "entra_id", "net_N"]],
  ["Keamanan", ["tpm", "encryption", "bitlocker", "bitlocker_N"]],
];

const split = (v: string, by: string | RegExp) => v.split(by).map((x) => x.trim()).filter(Boolean);
const yesNo = (v: string) => (/^(yes|true)$/i.test(v) ? "Ya" : /^(no|false)$/i.test(v) ? "Tidak" : v);
const VOLUME: Record<string, string> = {
  FullyEncrypted: "Terenkripsi penuh",
  FullyDecrypted: "Tidak terenkripsi",
  EncryptionInProgress: "Sedang dienkripsi",
  DecryptionInProgress: "Enkripsi sedang dilepas",
  EncryptionPaused: "Enkripsi dijeda",
  DecryptionPaused: "Pelepasan enkripsi dijeda",
};
const license = (v: string) => split(v, "|").map((x) => x.replace(/^key \.\.\./, "Key berakhiran ").replace(/^Licensed$/, "Berlisensi"));

/** Turns the PM tool's compact text into short lines; anything it doesn't recognise is shown as it came. */
function format(key: string, value: string): { label?: string; lines: string[] } {
  const base = key.replace(/_\d+$/, "");
  if (key === "ram_gb") return { lines: [`${value.replace(".", ",")} GB`] };
  if (key === "disk_sistem_gb") return { lines: [`${value} GB`] };
  if (key === "domain") return { label: /^workgroup:/i.test(value) ? "Workgroup" : undefined, lines: [value.replace(/^(domain|workgroup):\s*/i, "")] };
  if (key === "tpm") {
    const m = /^Present=(\w+), Ready=(\w+)$/i.exec(value);
    if (m) return { lines: [/true/i.test(m[1]) ? (/true/i.test(m[2]) ? "Ada, siap dipakai" : "Ada, belum siap") : "Tidak ada"] };
  }
  if (key === "entra_id") {
    return {
      lines: split(value, "|").map((x) => {
        const m = /^(\w+)=(\S+)(.*)$/.exec(x);
        return m ? `${m[1] === "AzureAD" ? "Azure AD" : m[1]}: ${yesNo(m[2])}${m[3]}` : x;
      }),
    };
  }
  if (base === "windows_license" || base === "office_license") return { lines: license(value) };
  if (base === "battery") return { lines: split(value, "|").map((x) => x[0].toUpperCase() + x.slice(1)) };
  if (base === "net") {
    const m = /^(.+?): MAC (.*?) \[(.+?)\], (\w+)(.*)$/.exec(value);
    if (m) {
      const link = m[4] === "Up" ? "Terhubung" : m[4] === "Disconnected" ? "Tidak terhubung" : m[4];
      return { label: m[1], lines: [`${link}${m[5]}`, `MAC ${m[2]}${m[3] === "Fixed" ? "" : ` · ${m[3]}`}`] };
    }
  }
  if (base === "bitlocker") {
    const m = /^(\S+) (\w+) \(Protection: (\w+)\)/.exec(value);
    if (m) return { label: `BitLocker drive ${m[1]}`, lines: [VOLUME[m[2]] ?? m[2], m[3] === "On" ? "Proteksi aktif" : m[3] === "Off" ? "Proteksi mati" : `Proteksi: ${m[3]}`] };
  }
  return { lines: [value] };
}

/** "office_license_2" → "Lisensi Office 2"; unknown keys fall back to "Nama field". */
function labelFor(key: string) {
  const [, base, n] = /^(.*?)(?:_(\d+))?$/.exec(key)!;
  const known = DEVICE_INFO_LABEL[key] ?? DEVICE_INFO_LABEL[base];
  const label = known ?? base.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
  return n && !DEVICE_INFO_LABEL[key] ? `${label} ${n}` : label;
}

/** assets.device_info grouped for the Spesifikasi tab. Empty groups are left out; unknown fields land in "Lainnya". */
export function deviceGroups(info: Record<string, unknown>): DeviceGroup[] {
  const rest = new Map(
    Object.entries(info)
      .filter(([k, v]) => k !== "checked_at" && v !== null && v !== undefined && v !== "")
      .map(([k, v]) => [k, String(v)] as const),
  );
  // Already part of "drive_sistem" ("… / 183.1 GB total").
  if (rest.has("drive_sistem")) rest.delete("disk_sistem_gb");

  const take = (key: string): DeviceField => {
    const { label, lines } = format(key, rest.get(key)!);
    rest.delete(key);
    return { key, label: label ?? labelFor(key), lines };
  };
  const groups = GROUPS.map(([title, keys]) => ({
    title,
    fields: keys.flatMap((k) => {
      if (!k.endsWith("_N")) return rest.has(k) ? [take(k)] : [];
      const numbered = new RegExp(`^${k.slice(0, -1)}\\d+$`);
      return [...rest.keys()]
        .filter((x) => numbered.test(x))
        .sort((a, b) => a.localeCompare(b, "en", { numeric: true }))
        .map(take);
    }),
  }));
  groups.push({ title: "Lainnya", fields: [...rest.keys()].sort().map(take) });
  return groups.filter((g) => g.fields.length > 0);
}
