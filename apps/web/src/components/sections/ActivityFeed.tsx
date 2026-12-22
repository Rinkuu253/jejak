import Link from "@/components/elements/Link";
import { Card } from "@/components/elements/Card";
import { EmptyState } from "@/components/blocks/EmptyState";
import { EventChip } from "@/components/blocks/StatusChip";
import type { AssetEvent } from "@/lib/api";
import { formatRelativeDay } from "@/lib/format";

export function ActivityFeed({ events }: { events: AssetEvent[] }) {
  return (
    <Card as="section" flush aria-labelledby="h-activity" className="flex-[2_1_520px]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
        <h2 id="h-activity" className="t-section m-0">Aktivitas terbaru</h2>
        <Link href="/assets" className="t-label">Lihat semua aset</Link>
      </div>
      {events.length === 0 ? (
        <div className="p-5"><EmptyState title="Belum ada aktivitas">Perubahan yang dicatat akan muncul di sini.</EmptyState></div>
      ) : (
        <ul className="m-0 list-none p-0">
          {events.map((e) => (
            <li key={e.id} className="flex items-start gap-4 border-b border-line-subtle px-5 py-4 last:border-b-0">
              <EventChip type={e.type} className="box-border w-28 justify-center" />
              <div className="min-w-0 flex-1">
                <span>
                  <Link href={`/assets/${encodeURIComponent(e.assetNumber!)}`} className="t-id">{e.assetNumber}</Link>{" "}
                  {e.assetModel ? `${e.assetModel} · ` : ""}{e.summary}
                </span>
                <span className="block t-caption text-ink-muted">
                  {e.meta ? `${e.meta} · ` : ""}dicatat oleh {e.createdByName ?? "sistem"}
                </span>
              </div>
              <span className="t-caption text-ink-muted">{formatRelativeDay(e.occurredAt)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
