"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { Icon, type IconName } from "@/components/elements/Icon";
import { cn } from "@/lib/cn";

export interface Option { value: string; label: string; /** What SuggestInput types when picked; defaults to `value`. */ text?: string; hint?: string; icon?: IconName; disabled?: boolean; group?: string }

const GAP = 4;
const EDGE = 8;
const MAX_HEIGHT = 320;

export const optionId = (listId: string, i: number) => `${listId}-${i}`;

/** Next enabled option from `from` in direction `step`, staying put at the ends. */
export function nextEnabled(options: Option[], from: number, step: 1 | -1) {
  for (let i = from + step; i >= 0 && i < options.length; i += step) if (!options[i]!.disabled) return i;
  return from;
}

/** Sets a native control's value the way typing would, so React's onChange (and the form's) fires. */
export function setNativeValue(el: HTMLInputElement | HTMLSelectElement, value: string) {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
}

/**
 * The one popup used by every dropdown. Rendered in a portal with fixed positioning so tables and cards with
 * overflow hidden can't clip it; opens upward when there is more room above.
 */
export function OptionList({ anchor, listId, options, active, selected, onActive, onPick, onClose, header, empty }: {
  anchor: RefObject<HTMLElement | null>;
  listId: string;
  options: Option[];
  active: number;
  selected?: string;
  onActive: (i: number) => void;
  onPick: (o: Option) => void;
  onClose: () => void;
  header?: ReactNode;
  empty: string;
}) {
  const popup = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<CSSProperties>({ opacity: 0 });

  useLayoutEffect(() => {
    const place = () => {
      const a = anchor.current?.getBoundingClientRect();
      if (!a) return;
      const below = window.innerHeight - a.bottom - GAP - EDGE;
      const above = a.top - GAP - EDGE;
      const up = below < 220 && above > below;
      const width = Math.min(Math.max(a.width, 180), window.innerWidth - EDGE * 2);
      setStyle({
        left: Math.max(EDGE, Math.min(a.left, window.innerWidth - width - EDGE)),
        width,
        maxHeight: Math.min(MAX_HEIGHT, up ? above : below),
        ...(up ? { bottom: window.innerHeight - a.top + GAP } : { top: a.bottom + GAP }),
      });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [anchor]);

  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const outside = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!popup.current?.contains(t) && !anchor.current?.contains(t)) close.current();
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [anchor]);

  useEffect(() => {
    document.getElementById(optionId(listId, active))?.scrollIntoView({ block: "nearest" });
  }, [listId, active]);

  return createPortal(
    // React bubbles events out of portals: keep the search box from triggering the form's own onChange.
    <div
      ref={popup}
      style={style}
      onChange={(e) => e.stopPropagation()}
      className="fixed z-50 flex flex-col overflow-hidden rounded-md border border-line bg-card text-[14px] leading-5 text-ink shadow-[0_8px_24px_rgb(0_0_0/0.18)]"
    >
      {header}
      <div id={listId} role="listbox" className="min-h-0 flex-1 overflow-y-auto p-1">
        {options.length === 0 && <div className="px-3 py-2.5 text-ink-muted">{empty}</div>}
        {options.map((o, i) => (
          <div key={`${o.group ?? ""}:${o.value}`} role="presentation">
            {o.group && o.group !== options[i - 1]?.group && (
              <div role="presentation" className="px-3 pt-2.5 pb-1 text-[12px] leading-4 font-semibold text-ink-muted">{o.group}</div>
            )}
            <div
              id={optionId(listId, i)}
              role="option"
              aria-selected={o.value === selected}
              aria-disabled={o.disabled || undefined}
              onPointerMove={() => !o.disabled && i !== active && onActive(i)}
              // Keeps focus on the control while clicking.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => !o.disabled && onPick(o)}
              className={cn(
                "flex min-h-10 items-center gap-2 rounded-sm px-3 py-2",
                o.disabled ? "cursor-not-allowed text-ink-muted opacity-60" : "cursor-pointer",
                i === active && !o.disabled && "bg-primary-soft",
              )}
            >
              {o.icon && <span className="flex text-primary"><Icon name={o.icon} /></span>}
              <span className="min-w-0 flex-1 break-words">
                <span className={o.value === selected ? "font-medium" : undefined}>{o.label}</span>
                {o.hint && <span className="block t-caption text-ink-muted">{o.hint}</span>}
              </span>
              {o.value === selected && <span className="flex text-primary"><Icon name="check" /></span>}
            </div>
          </div>
        ))}
      </div>
    </div>,
    document.body,
  );
}
