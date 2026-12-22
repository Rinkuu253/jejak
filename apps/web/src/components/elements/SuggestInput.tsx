"use client";

import { useId, useRef, useState, type InputHTMLAttributes, type KeyboardEvent } from "react";
import { Icon } from "@/components/elements/Icon";
import { Input } from "@/components/elements/Input";
import { nextEnabled, OptionList, optionId, setNativeValue, type Option } from "@/components/elements/OptionList";
import { cn } from "@/lib/cn";

const BUTTON = "absolute top-1/2 right-1 flex size-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent text-ink-muted hover:text-ink disabled:hidden";

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, "list"> {
  options: (string | Option)[];
  onPick?: (o: Option) => void;
  /** The list closed: the user picked, moved on or pressed Escape. */
  onClose?: () => void;
  /** Shown in the list when there is nothing to pick. */
  empty?: string;
  /** Value of the option that belongs to the text now; by default the one with the same text. */
  selected?: string;
  /** Last line of the list, whatever is typed; by default "Pakai ..." for text that is not in the list. null = none. */
  extra?: Option | null;
  /** The options are already the matches for the typed text (searched on the server). */
  filtered?: boolean;
}

const textOf = (o: Option) => o.text ?? o.value;
const norm = (s: string) => s.trim().toLowerCase();

/**
 * Search box that also takes plain text: pick from the list or just type something new. Replaces <input list> + <datalist>.
 * For fields where only existing data is allowed, use Select (it has a search box once the list is long).
 */
export function SuggestInput({ options, onChange, onPick, onClose, empty = "Belum ada pilihan. Ketik saja isinya.", selected, extra, filtered, readOnly, disabled, ...rest }: Props) {
  const listId = useId();
  const box = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  // null = show everything; otherwise only what matches the typed text.
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(-1);
  const [own, setOwn] = useState(String(rest.defaultValue ?? ""));
  const text = String(rest.value ?? own);

  const all = options.map((o): Option => (typeof o === "string" ? { value: o, label: o } : o));
  const same = text.trim() ? all.find((o) => norm(textOf(o)) === norm(text)) : undefined;
  const current = selected ?? same?.value;
  const last = extra !== undefined ? extra : text.trim() && !same ? { value: text, label: `Pakai "${text.trim()}"`, hint: "Isian baru", icon: "plus" as const } : null;
  const q = query?.trim().toLowerCase();
  const shown = q && !filtered ? all.filter((o) => `${o.label} ${o.hint ?? ""}`.toLowerCase().includes(q)) : [...all];
  if (last) shown.push(last);
  const usable = !readOnly && !disabled;
  const visible = open && usable;

  const input = () => box.current!.querySelector("input")!;
  const close = () => {
    setOpen(false);
    setActive(-1);
    onClose?.();
  };
  const showAll = () => {
    setQuery(null);
    setActive(-1);
    setOpen(true);
  };
  const openSearch = () => {
    showAll();
    // Someone is chosen: show the whole list to change it. Loose text: pick up the search where it was.
    if (!current) setQuery(input().value);
  };
  const pick = (o: Option) => {
    setNativeValue(input(), textOf(o));
    onPick?.(o); // after onChange, which only sees the text
    input().focus();
    close();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!usable) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!visible) openSearch();
      else setActive((i) => nextEnabled(shown, i, e.key === "ArrowDown" ? 1 : -1));
    } else if (e.key === "Enter" && visible && shown[active]) {
      e.preventDefault();
      pick(shown[active]);
    } else if (e.key === "Escape" && visible) {
      e.preventDefault();
      close();
    } else if (e.key === "Tab") close();
  };

  return (
    <span
      ref={box}
      className="relative block min-w-0"
      // Moving on without the Tab key (e.g. "next" on a phone keyboard). No relatedTarget = scrolling the list.
      onBlur={(e) => e.relatedTarget && !box.current!.contains(e.relatedTarget) && close()}
    >
      {!readOnly && <span className="pointer-events-none absolute inset-y-0 left-3 z-10 flex items-center text-ink-muted"><Icon name="search" /></span>}
      <Input
        {...rest}
        readOnly={readOnly}
        disabled={disabled}
        autoComplete="off"
        role="combobox"
        aria-expanded={visible}
        aria-controls={visible ? listId : undefined}
        aria-activedescendant={visible && active >= 0 ? optionId(listId, active) : undefined}
        aria-autocomplete="list"
        onChange={(e) => {
          setOwn(e.target.value);
          onChange?.(e);
          setQuery(e.target.value);
          setActive(-1);
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
        onClick={() => usable && !visible && openSearch()}
        className={cn(usable && "pr-11", !readOnly && "pl-9")}
      />
      {usable && !!text && (
        <button
          type="button"
          tabIndex={-1}
          aria-label="Kosongkan"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            setNativeValue(input(), "");
            input().focus();
          }}
          className={BUTTON}
        >
          <Icon name="close" />
        </button>
      )}
      {visible && (
        <OptionList
          anchor={box}
          listId={listId}
          options={shown}
          active={active}
          selected={current}
          onActive={setActive}
          onPick={pick}
          onClose={close}
          empty={empty}
        />
      )}
    </span>
  );
}
