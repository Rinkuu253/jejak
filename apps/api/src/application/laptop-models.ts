import { DomainError } from "../domain/asset";
import { NotFoundError } from "./errors";
import type { Repos, Session, UnitOfWork } from "./ports";
import { requireGlobal, scopeUnit } from "./scope";

interface Deps { uow: UnitOfWork }
export interface LaptopModelBody { brand?: string; name?: string; note?: string }

const text = (v?: string) => (v ?? "").trim().replace(/\s+/g, " ");

function validate(i: LaptopModelBody) {
  const brand = text(i.brand);
  const name = text(i.name);
  if (!brand || !name) throw new DomainError("Merek dan tipe wajib diisi");
  if (brand.length > 60 || name.length > 120) throw new DomainError("Merek maksimal 60 karakter dan tipe maksimal 120 karakter");
  return { brand, name, note: i.note?.trim() || null };
}

async function load(r: Repos, id: string) {
  const m = await r.laptopModels.get(id);
  if (!m) throw new NotFoundError("Tipe laptop tidak ditemukan");
  return m;
}

export const listModels = (d: Deps, s: Session, f: { unitId?: string; q?: string }) =>
  d.uow(s, (r) => r.laptopModels.list({ q: f.q, unitId: scopeUnit(s, f.unitId) }));

export const getModel = (d: Deps, s: Session, id: string) => d.uow(s, (r) => load(r, id));

export function createModel(d: Deps, s: Session, i: LaptopModelBody) {
  requireGlobal(s);
  const data = validate(i);
  return d.uow(s, async (r) => {
    const same = await r.laptopModels.findByName(data.brand, data.name);
    if (same) throw new DomainError(`Tipe ini sudah ada: ${same.brand} ${same.name}`);
    return r.laptopModels.create(data);
  });
}

export function updateModel(d: Deps, s: Session, id: string, i: LaptopModelBody) {
  requireGlobal(s);
  const data = validate(i);
  return d.uow(s, async (r) => {
    await load(r, id);
    const same = await r.laptopModels.findByName(data.brand, data.name);
    if (same && same.id !== id) throw new DomainError(`Tipe ini sudah ada: ${same.brand} ${same.name}. Pakai Gabungkan kalau dua-duanya tipe yang sama.`);
    await r.laptopModels.update(id, data);
  });
}

export function mergeModel(d: Deps, s: Session, id: string, intoId: string) {
  requireGlobal(s);
  if (id === intoId) throw new DomainError("Pilih tipe lain sebagai tujuan");
  return d.uow(s, async (r) => {
    await load(r, id);
    await load(r, intoId);
    await r.laptopModels.merge(id, intoId);
  });
}

export function deleteModel(d: Deps, s: Session, id: string) {
  requireGlobal(s);
  return d.uow(s, async (r) => {
    const m = await load(r, id);
    if (m.total + m.gone > 0) throw new DomainError(`Tipe ini masih dipakai ${m.total + m.gone} aset. Gabungkan ke tipe lain kalau dobel.`);
    await r.laptopModels.remove(id);
  });
}
