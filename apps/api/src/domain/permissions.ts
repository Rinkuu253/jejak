import { PERMISSION_ACTIONS, type Action } from "./values";

export { PERMISSION_ACTIONS as ACTIONS, type Action };

export interface MenuDef {
  key: string;
  label: string;
  group: string;
  sortOrder: number;
  /** Actions that make sense for this menu; the rest show "—" in the matrix. */
  actions: readonly Action[];
}

const ALL = PERMISSION_ACTIONS;
const CRUD: readonly Action[] = ["view", "create", "update", "delete"];

/** Default rows for the `menus` table; bootstrap upserts these. */
export const MENUS: readonly MenuDef[] = [
  { key: "home", label: "Beranda", group: "Umum", sortOrder: 10, actions: ["view"] },
  { key: "assets", label: "Data aset", group: "Aset", sortOrder: 20, actions: ALL },
  { key: "record", label: "Catat perubahan", group: "Aset", sortOrder: 30, actions: ["view", "create"] },
  { key: "pm", label: "Maintenance", group: "Aset", sortOrder: 40, actions: ALL },
  // "view" opens the list and lets the user reveal a recovery key.
  { key: "bitlocker", label: "BitLocker database", group: "Aset", sortOrder: 45, actions: ["view"] },
  { key: "network", label: "Daftar MAC", group: "Aset", sortOrder: 47, actions: CRUD },
  { key: "email", label: "Database email", group: "Aset", sortOrder: 48, actions: CRUD },
  { key: "licenses", label: "Lisensi", group: "Aset", sortOrder: 49, actions: CRUD },
  { key: "docs", label: "Dokumen", group: "Aset", sortOrder: 50, actions: ["view", "create", "update", "export"] },
  { key: "report", label: "Laporan", group: "Umum", sortOrder: 60, actions: ["view", "export"] },
  { key: "employees", label: "Karyawan", group: "Master data", sortOrder: 65, actions: CRUD },
  { key: "users", label: "Pengguna", group: "Master data", sortOrder: 70, actions: ALL },
  { key: "roles", label: "Role & hak akses", group: "Master data", sortOrder: 80, actions: CRUD },
  { key: "units", label: "Unit", group: "Master data", sortOrder: 90, actions: CRUD },
  { key: "models", label: "Merek & tipe laptop", group: "Master data", sortOrder: 95, actions: CRUD },
  { key: "kb", label: "Panduan & knowledge", group: "Master data", sortOrder: 100, actions: ALL },
];

/** "menu.action", e.g. "assets.view". */
export type Permission = string;
export const permission = (menu: string, action: Action): Permission => `${menu}.${action}`;

export const allPermissions = (menus: readonly Pick<MenuDef, "key" | "actions">[]): Permission[] =>
  menus.flatMap((m) => m.actions.map((a) => permission(m.key, a)));

/** Drops entries the catalog doesn't allow and makes any granted action also grant "view" on that menu. */
export function sanitizePermissions(input: readonly string[], menus: readonly Pick<MenuDef, "key" | "actions">[]): Permission[] {
  const valid = allPermissions(menus);
  const allowed = new Set(valid);
  const out = new Set(input.filter((p) => allowed.has(p)));
  for (const p of [...out]) out.add(permission(p.split(".")[0], "view"));
  return valid.filter((p) => out.has(p));
}

const grant = (map: Record<string, Action[]>): Permission[] =>
  Object.entries(map).flatMap(([menu, acts]) => acts.map((a) => permission(menu, a)));

export const DEFAULT_ROLES: { name: string; description: string; allUnits: boolean; permissions: Permission[] }[] = [
  { name: "Admin IT", description: "Kelola semua unit dan master data", allUnits: true, permissions: allPermissions(MENUS) },
  {
    name: "Teknisi",
    description: "Catat perubahan, maintenance, audit dan dokumen",
    allUnits: false,
    permissions: grant({
      home: ["view"],
      assets: ["view", "create", "update", "export"],
      record: ["view", "create"],
      pm: ["view", "create", "update", "export"],
      network: ["view", "create", "update"],
      email: ["view", "create", "update"],
      licenses: ["view", "create", "update"],
      employees: ["view", "create", "update"],
      docs: ["view", "create", "update", "export"],
      models: ["view"],
      report: ["view", "export"],
      kb: ["view", "create", "update"],
    }),
  },
  {
    name: "Viewer",
    description: "Hanya melihat dan mengunduh laporan",
    allUnits: false,
    permissions: grant({
      home: ["view"],
      assets: ["view", "export"],
      pm: ["view", "export"],
      network: ["view"],
      email: ["view"],
      licenses: ["view"],
      employees: ["view"],
      docs: ["view", "export"],
      models: ["view"],
      report: ["view", "export"],
      kb: ["view"],
    }),
  },
];
