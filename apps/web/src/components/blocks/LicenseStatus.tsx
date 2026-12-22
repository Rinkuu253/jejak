import { Chip } from "@/components/elements/Chip";
import { formatDate, formatNumber } from "@/lib/format";

type Expiry = { expiresAt: string | null; daysLeft: number | null };

/** End date, with a chip once it needs attention (same 60 days as the "Segera habis" filter). */
export function LicenseExpiry({ license: { expiresAt, daysLeft } }: { license: Expiry }) {
  if (!expiresAt || daysLeft === null) return <>Tanpa batas waktu</>;
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span className="whitespace-nowrap">{formatDate(expiresAt)}</span>
      {daysLeft < 0 ? <Chip tone="danger">Sudah habis</Chip> : daysLeft <= 60 ? <Chip tone="warning">{daysLeft === 0 ? "Habis hari ini" : `${daysLeft} hari lagi`}</Chip> : null}
    </span>
  );
}

export function LicenseLeft({ license: { seats, used } }: { license: { seats: number; used: number } }) {
  return used > seats ? <Chip tone="danger">Kelebihan {formatNumber(used - seats)}</Chip> : <>{formatNumber(seats - used)}</>;
}
