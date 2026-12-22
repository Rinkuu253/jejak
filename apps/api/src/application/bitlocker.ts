import { NotFoundError } from "./errors";
import type { BitlockerFilter, Session, UnitOfWork } from "./ports";
import { scopeUnit } from "./scope";

interface Deps { uow: UnitOfWork }

/** Recovery keys per laptop and drive. The keys themselves are left out; revealKey() returns one at a time. */
export function listKeys(d: Deps, s: Session, f: BitlockerFilter) {
  return d.uow(s, (r) => r.bitlocker.list({ ...f, unitId: scopeUnit(s, f.unitId) }));
}

export function revealKey(d: Deps, s: Session, id: string) {
  return d.uow(s, async (r) => {
    const recoveryKey = await r.bitlocker.reveal(id);
    if (!recoveryKey) throw new NotFoundError("Recovery key tidak ditemukan");
    return { recoveryKey };
  });
}
