import type { AssetCondition, AssetStatus } from "./values";

export const STATUS_LABEL: Record<AssetStatus, string> = {
  in_use: "Dipakai",
  available: "Tersedia",
  repair: "Perbaikan",
  lost: "Hilang",
  disposed: "Dihapuskan",
};

export class DomainError extends Error {}

export const EVENT_TYPES = [
  "register",
  "handover",
  "return",
  "move",
  "repair",
  "upgrade",
  "lost",
  "dispose",
  "correction",
  "maintenance",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

/** Types a user can record from the "Catat perubahan" form. */
export const RECORDABLE_EVENT_TYPES = EVENT_TYPES.filter(
  (t) => t !== "register" && t !== "maintenance",
) as readonly EventType[];

export const STOCK_LOCATION = "Gudang IT";
export const REPAIR_LOCATION = "Tempat servis";
export const IT_ROOM = "Ruang IT";

export const CONDITION_LABEL: Record<AssetCondition, string> = {
  new: "Baru",
  good: "Baik",
  minor_damage: "Rusak ringan",
  major_damage: "Rusak berat",
};

/** The part of an asset that events change. PIC name rides along so history stays readable. */
export interface AssetState {
  status: AssetStatus;
  employeeId: string | null;
  picName: string | null;
  location: string | null;
  condition: AssetCondition | null;
  accessories: string | null;
}

export interface EventInput {
  type: EventType;
  /** The holder from the employee list, with the name as it was at that moment. */
  picName?: string;
  employeeId?: string;
  location?: string;
  condition?: AssetCondition;
  accessories?: string;
  note?: string;
  repairBy?: "vendor" | "internal";
  estimatedDone?: string;
}

/** Snapshot keys as stored in asset_events.before_state / after_state. */
export type Snapshot = Partial<{
  status: AssetStatus;
  employee_id: string | null;
  /** Only in events from before the employee list: the holder's Jejak account. */
  pic_user_id: string | null;
  pic_name: string | null;
  location: string | null;
  condition: AssetCondition | null;
  accessories: string | null;
  unit_id: string;
  details: Record<string, string>;
}>;

const clean = (v?: string) => (v && v.trim() ? v.trim() : undefined);

/** Pure state transition: what the asset looks like after the event. */
export function applyEvent(state: AssetState, raw: EventInput): AssetState {
  const location = clean(raw.location);
  const accessories = clean(raw.accessories);
  const picName = clean(raw.picName);
  const next: AssetState = { ...state };

  // Flow guards: the data stays loose, but a closed asset can't quietly come back into use.
  if (state.status === "disposed" && raw.type !== "correction") {
    throw new DomainError("Aset ini sudah dihapuskan. Riwayatnya hanya bisa dikoreksi.");
  }
  if (state.status === "lost" && !["return", "dispose", "correction"].includes(raw.type)) {
    throw new DomainError("Aset ini tercatat hilang. Catat pengembalian (ditemukan) atau penghapusan dulu.");
  }

  switch (raw.type) {
    case "handover":
      if (!picName) throw new DomainError("Nama penerima wajib diisi");
      if (!location) throw new DomainError("Lokasi baru wajib diisi");
      Object.assign(next, { status: "in_use", employeeId: raw.employeeId ?? null, picName, location });
      break;
    case "return":
      Object.assign(next, { status: "available", employeeId: null, picName: null, location: location ?? STOCK_LOCATION });
      break;
    case "move":
      if (!location) throw new DomainError("Lokasi baru wajib diisi");
      next.location = location;
      break;
    case "repair":
      next.status = "repair";
      next.location = raw.repairBy === "internal" ? IT_ROOM : REPAIR_LOCATION;
      break;
    case "upgrade":
      break;
    case "lost":
      Object.assign(next, { status: "lost", location: null });
      break;
    case "dispose":
      Object.assign(next, { status: "disposed", employeeId: null, picName: null, location: location ?? STOCK_LOCATION });
      break;
    case "correction":
      if (picName) Object.assign(next, { employeeId: raw.employeeId ?? null, picName });
      if (location) next.location = location;
      break;
    default:
      throw new DomainError(`Jenis perubahan tidak didukung: ${raw.type}`);
  }
  if (raw.condition && raw.type !== "lost") next.condition = raw.condition;
  if (accessories && ["handover", "return", "correction", "upgrade"].includes(raw.type)) next.accessories = accessories;
  return next;
}

const SNAP_KEYS: [keyof AssetState, keyof Snapshot][] = [
  ["status", "status"],
  ["location", "location"],
  ["condition", "condition"],
  ["accessories", "accessories"],
];

/** Only the fields that changed, before and after. employee_id and pic_name always go together. */
export function diffSnapshots(before: AssetState, after: AssetState): { before: Snapshot; after: Snapshot } {
  const b: Snapshot = {};
  const a: Snapshot = {};
  for (const [field, key] of SNAP_KEYS) {
    if (before[field] !== after[field]) {
      (b as Record<string, unknown>)[key] = before[field];
      (a as Record<string, unknown>)[key] = after[field];
    }
  }
  if (before.employeeId !== after.employeeId || before.picName !== after.picName) {
    Object.assign(b, { employee_id: before.employeeId, pic_name: before.picName });
    Object.assign(a, { employee_id: after.employeeId, pic_name: after.picName });
  }
  return { before: b, after: a };
}

/** Repair extras that are not asset fields; stored under after_state.details. */
export function eventDetails(raw: EventInput): Record<string, string> | undefined {
  if (raw.type !== "repair") return undefined;
  const d: Record<string, string> = { repair_by: raw.repairBy === "internal" ? "internal" : "vendor" };
  const done = clean(raw.estimatedDone);
  if (done) d.estimated_done = done;
  return d;
}

export interface EventView {
  type: EventType;
  before: Snapshot | null;
  after: Snapshot | null;
  note: string | null;
  ticketNo: string | null;
}

/** Turns a stored event into the one-line summary + meta line shown in timelines. */
export function describeEvent(e: EventView): { summary: string; meta: string | null } {
  const b = e.before ?? {};
  const a = e.after ?? {};
  const note = e.note?.trim() || null;
  const ticket = e.ticketNo ? `Tiket ${e.ticketNo}` : null;
  const join = (...p: (string | null | undefined)[]) => p.filter(Boolean).join(" · ") || null;
  const cond = a.condition ? CONDITION_LABEL[a.condition].toLowerCase() : null;

  switch (e.type) {
    case "register":
      return { summary: note ?? "Masuk dari data master aset", meta: null };
    case "handover":
      return {
        summary: join(`Dari ${b.pic_name ?? "stok IT"} ke ${a.pic_name ?? "—"}`, a.location)!,
        meta: join(note, ticket),
      };
    case "return":
      return { summary: join(`Dari ${b.pic_name ?? "—"} ke stok IT`, cond && `kondisi ${cond}`)!, meta: join(note, ticket) };
    case "move":
      return { summary: `${b.location ?? "—"} → ${a.location ?? "—"}`, meta: join(note, ticket) };
    case "repair": {
      const d = a.details ?? {};
      return {
        summary: note ?? "Dikirim untuk diperbaiki",
        meta: join(
          d.repair_by === "internal" ? "Tim IT sendiri" : "Vendor / tempat servis",
          ticket,
          d.estimated_done && `Perkiraan selesai ${d.estimated_done}`,
        ),
      };
    }
    case "upgrade":
      return { summary: note ?? "Upgrade komponen", meta: ticket };
    case "lost":
      return { summary: note ?? "Dilaporkan hilang", meta: ticket };
    case "dispose":
      return { summary: note ?? "Dihapuskan dari daftar aset aktif", meta: ticket };
    case "correction":
      return { summary: note ?? "Koreksi catatan", meta: ticket };
    case "maintenance":
      return { summary: note ?? "Maintenance selesai", meta: null };
  }
}
