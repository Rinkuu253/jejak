import { cn } from "@/lib/cn";

/** Large selectable card used for the "what happened" and document-mode pickers. */
export function ChoiceCard({ label, description, selected, onSelect, radio, minHeight = "min-h-[76px]", disabled }: { label: string; description: string; selected: boolean; onSelect: () => void; radio?: boolean; minHeight?: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role={radio ? "radio" : undefined}
      aria-checked={radio ? selected : undefined}
      aria-pressed={radio ? undefined : selected}
      onClick={onSelect}
      disabled={disabled}
      className={cn(
        "focus-ring box-border flex cursor-pointer flex-col disabled:cursor-not-allowed disabled:opacity-50 gap-0.5 rounded-md px-4 py-3 text-left text-ink",
        minHeight,
        selected ? "border-2 border-primary bg-primary-soft" : "border border-line-control bg-card",
      )}
    >
      <span className="t-strong">{label}</span>
      <span className="t-caption text-ink-muted">{description}</span>
    </button>
  );
}
