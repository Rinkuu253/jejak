import { NotFoundError } from "./errors";
import type { BitlockerFilter, Session, UnitOfWork } from "./ports";
import { scopeUnit } from "./scope";

interface Deps { uow: UnitOfWork }

/** Recovery keys per laptop and drive. The keys themselves are left out; revealKey() returns one at a time. */
export function listKeys(d: Deps, s: Session, f: BitlockerFilter) {
  return d.uow(s, (r) => r.bitlocker.list({ ...f, unitId: scopeUnit(s, f.unitId) }));
}

/** Who opened which key, newest first. */
export function listKeyViews(d: Deps, s: Session, f: BitlockerFilter) {
  return d.uow(s, (r) => r.bitlocker.views({ ...f, unitId: scopeUnit(s, f.unitId) }));
}

/** For the PM tool: a key may be wiped from its report file only once this says it is stored. */
export function knownKeys(d: Deps, s: Session, recoveryKeys: string[]) {
  return d.uow(s, async (r) => ({ known: await r.bitlocker.known(recoveryKeys) }));
}

export function revealKey(d: Deps, s: Session, id: string) {
  return d.uow(s, async (r) => {
    const recoveryKey = await r.bitlocker.reveal(id, s.userId);
    if (!recoveryKey) throw new NotFoundError("Recovery key tidak ditemukan");
    return { recoveryKey };
  });
}
