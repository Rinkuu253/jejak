"use client";

import { Children, Fragment, isValidElement, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type SelectHTMLAttributes } from "react";
import { Icon } from "@/components/elements/Icon";
import { nextEnabled, OptionList, optionId, setNativeValue, type Option } from "@/components/elements/OptionList";
import { cn } from "@/lib/cn";
import { CONTROL } from "@/lib/control";
import { useFieldProps } from "@/lib/field-context";

/** Lists longer than this get a search box. */
const SEARCH_FROM = 8;

type ElementProps = { children?: ReactNode; value?: string | number; disabled?: boolean; label?: string };

const textOf = (n: ReactNode): string =>
  Children.toArray(n).map((c) => (isValidElement<ElementProps>(c) ? textOf(c.props.children) : String(c))).join("");

/** Reads <option> / <optgroup> children, so this is used exactly like a native <select>. */
function readOptions(nodes: ReactNode, group?: string): Option[] {
  return Children.toArray(nodes).flatMap((n): Option[] => {
    if (!isValidElement<ElementProps>(n)) return [];
    if (n.type === Fragment) return readOptions(n.props.children, group);
    if (n.type === "optgroup") return readOptions(n.props.children, n.props.label);
    const label = textOf(n.props.children);
    return [{ value: String(n.props.value ?? label), label, disabled: n.props.disabled, group }];
  });
}

const matches = (o: Option, q: string) => `${o.label} ${o.group ?? ""}`.toLowerCase().includes(q);

interface Props extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "multiple" | "size"> {
  /** Smaller control for table footers and inline use. */
  compact?: boolean;
}

/**
 * Dropdown used everywhere. A hidden native <select> still holds the value, so FormData, `required`, form.reset()
 * and onChange={(e) => e.target.value} work as usual; only what the user sees and touches is ours.
 */
export function Select({ children, className, compact, value, defaultValue, onChange, disabled, required, "aria-label": ariaLabel, ...rest }: Props) {
  const field = useFieldProps();
  const listId = useId();
  const options = readOptions(children);
  const native = useRef<HTMLSelectElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [inner, setInner] = useState(() => String(defaultValue ?? options.find((o) => !o.disabled)?.value ?? ""));
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  const current = value !== undefined ? String(value) : inner;
  const chosen = options.find((o) => o.value === current);
  const searchable = options.length > SEARCH_FROM;
  // The disabled "Pilih …" line only serves as placeholder text; it is not something to pick.
  const filterBy = (text: string) => options.filter((o) => !(o.disabled && o.value === "") && matches(o, text.trim().toLowerCase()));
  const shown = filterBy(query);

  // The browser has the last word (options that changed, a default that is no longer in the list).
  useEffect(() => {
    if (value === undefined && native.current && native.current.value !== inner) setInner(native.current.value);
  });
  useEffect(() => {
    const form = native.current?.form;
    if (!form) return;
    const onReset = () => setTimeout(() => native.current && setInner(native.current.value));
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, []);

  const search = (text: string) => {
    setQuery(text);
    setActive(Math.max(0, filterBy(text).findIndex((o) => !o.disabled)));
  };
  const show = () => {
    setQuery("");
    setActive(Math.max(0, filterBy("").findIndex((o) => o.value === current)));
    setOpen(true);
  };
  const close = (refocus = true) => {
    setOpen(false);
    setQuery("");
    if (refocus) trigger.current?.focus();
  };
  const pick = (o: Option) => {
    close();
    if (native.current && o.value !== current) setNativeValue(native.current, o.value);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const typed = e.key.length === 1 && e.key !== " " && !e.ctrlKey && !e.metaKey && !e.altKey;
    if (!open) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        show();
      } else if (typed) {
        e.preventDefault();
        if (searchable) {
          show();
          search(e.key);
        } else {
          const hit = shown.findIndex((o) => !o.disabled && o.label.toLowerCase().startsWith(e.key.toLowerCase()));
          show();
          if (hit >= 0) setActive(hit);
        }
      }
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => nextEnabled(shown, i, e.key === "ArrowDown" ? 1 : -1));
    } else if (e.key === "Enter" || (e.key === " " && !searchable)) {
      e.preventDefault();
      const o = shown[active];
      if (o && !o.disabled) pick(o);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === "Tab") {
      close();
    } else if (typed && searchable && e.target === trigger.current) {
      // Touch screens leave the focus on the button; typing there still searches.
      e.preventDefault();
      search(query + e.key);
    } else if (typed && !searchable) {
      const hit = shown.findIndex((o) => !o.disabled && o.label.toLowerCase().startsWith(e.key.toLowerCase()));
      if (hit >= 0) setActive(hit);
    }
  };

  const activeId = open && shown[active] ? optionId(listId, active) : undefined;

  return (
    <span className={cn("relative block min-w-0", className ?? "w-full")}>
      <button
        ref={trigger}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={activeId}
        aria-required={required || undefined}
        aria-label={ariaLabel ? `${ariaLabel}: ${chosen?.label ?? ""}` : undefined}
        {...field}
        disabled={disabled}
        onClick={() => (open ? close() : show())}
        onKeyDown={onKeyDown}
        className={cn(CONTROL, "flex cursor-pointer items-center gap-2 text-left [font-weight:inherit]", compact ? "h-9 px-2" : "h-[var(--control-height)]", open && "border-primary")}
      >
        <span className={cn("min-w-0 flex-1 truncate", !current && "text-ink-muted")}>{chosen?.label ?? "Pilih"}</span>
        <span className={cn("flex text-ink-muted transition-transform motion-reduce:transition-none", open && "rotate-180")}><Icon name="arrowDown" /></span>
      </button>
      <select
        ref={native}
        tabIndex={-1}
        aria-hidden="true"
        className="sr-only"
        value={value}
        defaultValue={value === undefined ? defaultValue : undefined}
        disabled={disabled}
        required={required}
        onChange={(e) => {
          setInner(e.target.value);
          onChange?.(e);
        }}
        {...rest}
      >
        {children}
      </select>
      {open && (
        <OptionList
          anchor={trigger}
          listId={listId}
          options={shown}
          active={active}
          selected={current}
          onActive={setActive}
          onPick={pick}
          onClose={() => close(false)}
          empty="Tidak ada yang cocok"
          header={
            searchable && (
              <div className="border-b border-line-subtle p-2">
                <input
                  type="text"
                  role="combobox"
                  aria-expanded="true"
                  aria-controls={listId}
                  aria-activedescendant={activeId}
                  aria-label="Cari pilihan"
                  placeholder="Cari…"
                  autoComplete="off"
                  // On touch screens the keyboard would cover the list, so it waits for a tap there.
                  ref={(el) => {
                    if (el && document.activeElement !== el && window.matchMedia("(pointer: fine)").matches && !el.dataset.seen) {
                      el.dataset.seen = "1";
                      el.focus({ preventScroll: true });
                    }
                  }}
                  value={query}
                  onChange={(e) => {
                    search(e.target.value);
                  }}
                  onKeyDown={onKeyDown}
                  className={cn(CONTROL, "h-9")}
                />
              </div>
            )
          }
        />
      )}
    </span>
  );
}
