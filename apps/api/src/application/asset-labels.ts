import { DomainError } from "../domain/asset";
import { generateAssetLabelsPdf, type AssetLabel } from "../infrastructure/pdf";
import { NotFoundError } from "./errors";
import type { Session, UnitOfWork } from "./ports";

const MAX_LABELS = 60;

/** Sticker sheet for the given asset numbers. Every number must exist in the viewer's scope. */
export function assetLabelsPdf(uow: UnitOfWork, s: Session, numbers: string[]) {
  const list = [...new Set(numbers.map((n) => n.trim()).filter(Boolean))];
  if (!list.length) throw new DomainError("Pilih aset dulu");
  if (list.length > MAX_LABELS) throw new DomainError(`Maksimal ${MAX_LABELS} label sekali cetak`);

  return uow(s, async (r) => {
    const labels: AssetLabel[] = [];
    const missing: string[] = [];
    for (const number of list) {
      const a = await r.assets.findByNumber(number);
      if (!a || (s.unitId && s.unitId !== a.unitId)) {
        missing.push(number);
        continue;
      }
      const [unit] = await r.units.list(a.unitId);
      labels.push({
        assetNumber: a.assetNumber,
        unitName: unit?.name ?? "",
        description: a.description,
        model: a.model,
        serialNumber: a.serialNumber,
      });
    }
    if (missing.length) throw new NotFoundError(`Aset tidak ditemukan: ${missing.join(", ")}`);
    return generateAssetLabelsPdf(labels);
  });
}
