import { Chip } from "@/components/elements/Chip";
import { EVENT_META, STATUS_META, type AssetStatus, type EventType } from "@/lib/labels";

export const StatusChip = ({ status }: { status: AssetStatus }) => (
  <Chip tone={STATUS_META[status].tone}>{STATUS_META[status].label}</Chip>
);

export const EventChip = ({ type, className }: { type: EventType; className?: string }) => (
  <Chip tone={EVENT_META[type].tone} className={className}>
    {EVENT_META[type].label}
  </Chip>
);
