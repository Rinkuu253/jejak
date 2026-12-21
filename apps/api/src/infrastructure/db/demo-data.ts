import type { AssetCondition, AssetStatus } from "../../domain/values";
import type { EventType } from "../../domain/asset";

/** People who hold devices. They get the Viewer role and an unusable password until an admin resets it. */
export const demoPeople = [
  { key: "rina", fullName: "Rina Anggraini", username: "rina.a", department: "Finance" },
  { key: "budi", fullName: "Budi Santoso", username: "budi.s", department: "QA" },
  { key: "andi", fullName: "Andi Pratama", username: "andi.p", department: "Sales" },
  { key: "sari", fullName: "Sari Wulandari", username: "sari.w", department: "Production" },
  { key: "yoga", fullName: "Yoga Pratama", username: "yoga.p", department: "IT" },
] as const;
export type DemoPerson = (typeof demoPeople)[number]["key"];

interface DemoAsset {
  n: string;
  desc: string;
  make: string;
  model: string;
  group: "NBPC" | "PRN" | "MON";
  crit: "Low" | "Medium" | "High";
  status: AssetStatus;
  pic: DemoPerson | null;
  location: string | null;
  condition: AssetCondition;
  last: { type: EventType; daysAgo: number; note?: string; ticket?: string; from?: string };
}

// Mirrors the sample rows in the design's "Data aset" screen.
export const demoAssets: DemoAsset[] = [
  { n: "NBK001", desc: "BA17ITBAN006", make: "Dell", model: "Latitude 5440", group: "NBPC", crit: "Medium", status: "in_use", pic: "rina", location: "Kantor pusat · Lt.5", condition: "good", last: { type: "handover", daysAgo: 1 } },
  { n: "NBK002", desc: "BA17ITBAN011", make: "Lenovo", model: "ThinkPad T14", group: "NBPC", crit: "Medium", status: "repair", pic: "budi", location: "Tempat servis", condition: "minor_damage", last: { type: "repair", daysAgo: 1, note: "Beberapa tombol keyboard tidak berfungsi. Masih garansi.", ticket: "INC-004512" } },
  { n: "DTP014", desc: "BA17ITBAD014", make: "HP", model: "ProDesk 400 G9", group: "NBPC", crit: "Medium", status: "in_use", pic: "budi", location: "Pabrik Cikarang", condition: "good", last: { type: "handover", daysAgo: 1, note: "Pinjaman sementara selama NBK002 diperbaiki" } },
  { n: "NBK017", desc: "BA17ITBAN017", make: "Dell", model: "Latitude 7440", group: "NBPC", crit: "Medium", status: "in_use", pic: "andi", location: "Remote · Surabaya", condition: "good", last: { type: "upgrade", daysAgo: 2, note: "RAM 16 GB jadi 32 GB, modul dari stok." } },
  { n: "PRN003", desc: "Printer Finance Lt.5", make: "Epson", model: "L15150", group: "PRN", crit: "Low", status: "in_use", pic: null, location: "Kantor pusat · Lt.5", condition: "good", last: { type: "move", daysAgo: 2, from: "Kantor pusat · Lt.3", note: "Ikut pindah tim Finance" } },
  { n: "DTP031", desc: "BA17ITBAD031", make: "HP", model: "EliteDesk 800 G6", group: "NBPC", crit: "High", status: "in_use", pic: "sari", location: "Pabrik Cikarang", condition: "good", last: { type: "maintenance", daysAgo: 4, note: "Maintenance selesai, 1 catatan: disk mulai aus" } },
  { n: "NBK009", desc: "BA17ITBAN009", make: "Asus", model: "ExpertBook B1", group: "NBPC", crit: "Medium", status: "lost", pic: "andi", location: null, condition: "good", last: { type: "lost", daysAgo: 5, note: "Dilaporkan hilang setelah kunjungan ke klien" } },
  { n: "NBK025", desc: "BA17ITBAN025", make: "Lenovo", model: "ThinkPad E14", group: "NBPC", crit: "Medium", status: "available", pic: null, location: "Gudang IT", condition: "new", last: { type: "register", daysAgo: 6 } },
  { n: "MON041", desc: "Monitor 24 inci", make: "Dell", model: "P2422H", group: "MON", crit: "Low", status: "in_use", pic: "rina", location: "Kantor pusat · Lt.5", condition: "good", last: { type: "handover", daysAgo: 1 } },
];

export const demoDeviceInfo = {
  cpu: "Intel Core i5-1345U",
  ram: "16 GB",
  storage: "512 GB SSD · sehat",
  os: "Windows 11 Pro",
  battery: "91% dari kondisi baru",
  encryption: "Aktif",
  checked_at: new Date(Date.now() - 9 * 86_400_000).toISOString(),
};
