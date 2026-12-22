import { DomainError } from "../domain/asset";
import { isIpv4, requireMac } from "../domain/network";
import { NotFoundError } from "./errors";
import type { NetworkEntry, NetworkFilter, Repos, Session, UnitOfWork } from "./ports";
import { scopeUnit } from "./scope";

interface Deps { uow: UnitOfWork }
export interface MacInput { mac?: string; host?: string; unitId?: string; adapter?: string; ip?: string; note?: string }

const text = (v?: string) => v?.trim() || null;

export const listMacs = (d: Deps, s: Session, f: NetworkFilter) =>
  d.uow(s, (r) => r.network.list({ ...f, unitId: scopeUnit(s, f.unitId) }));

export const listHosts = (d: Deps, s: Session) => d.uow(s, (r) => r.network.hosts(s.unitId ?? undefined));

export const getMac = (d: Deps, s: Session, id: string) => d.uow(s, (r) => load(r, id));

async function load(r: Repos, id: string) {
  const row = await r.network.get(id);
  if (!row) throw new NotFoundError("MAC address tidak ditemukan");
  return row;
}

/** `host` is a hostname or asset number: an asset of the unit that matches is linked, anything else is kept as text. */
async function entry(r: Repos, s: Session, i: MacInput, current?: { id: string; assetId: string | null }): Promise<NetworkEntry> {
  const mac = requireMac(i.mac ?? "");
  const host = text(i.host);
  if (!host) throw new DomainError("Hostname wajib diisi");
  const ip = text(i.ip);
  if (ip && !isIpv4(ip)) throw new DomainError("Format IP tidak valid, mis. 192.168.1.20");

  const taken = await r.network.findMac(mac, current?.id);
  if (taken) throw new DomainError(`MAC ${mac} sudah tercatat di ${taken.hostname ?? taken.assetNumber}`);

  const unitId = scopeUnit(s, i.unitId) ?? s.homeUnitId;
  if (!(await r.units.get(unitId))) throw new DomainError("Unit tidak ditemukan");
  const matches = await r.network.matchHost(host, unitId);
  const asset = matches.find((a) => a.id === current?.assetId) ?? matches[0];
  if (matches.length > 1 && asset.id !== current?.assetId) {
    throw new DomainError(`Ada ${matches.length} aset dengan hostname ${host}. Isi nomor asetnya: ${matches.map((a) => a.assetNumber).join(", ")}`);
  }
  return {
    assetId: asset?.id ?? null,
    unitId: asset ? null : unitId,
    hostname: asset ? null : host,
    mac,
    adapter: text(i.adapter),
    lastIp: ip,
    note: text(i.note),
  };
}

export const createMac = (d: Deps, s: Session, i: MacInput) =>
  d.uow(s, async (r) => r.network.create(await entry(r, s, i), s.userId));

export function updateMac(d: Deps, s: Session, id: string, i: MacInput) {
  return d.uow(s, async (r) => {
    const row = await load(r, id);
    // The next PM tool report would undo any other change.
    await r.network.update(id, row.source === "pm" ? { note: text(i.note) } : await entry(r, s, i, row), s.userId);
  });
}

export const deleteMac = (d: Deps, s: Session, id: string) =>
  d.uow(s, async (r) => {
    await load(r, id);
    await r.network.remove(id);
  });
