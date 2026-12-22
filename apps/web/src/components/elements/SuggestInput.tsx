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
  /** Looks and acts like a search box: icon in front, list on click, a button to clear. */
  search?: {
    /** Shown in the list when there is nothing to pick. */
    empty: string;
    /** Value of the option that belongs to the text now. */
    selected?: string;
    /** Always last in the list, whatever is typed. */
    extra?: Option;
  };
}

/** Text input with suggestions: pick one or type something new. Replaces <input list> + <datalist>. */
export function SuggestInput({ options, onChange, onPick, onClose, search, readOnly, disabled, ...rest }: Props) {
  const listId = useId();
  const box = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  // null = show everything; otherwise only what matches the typed text.
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(-1);

  const all = options.map((o): Option => (typeof o === "string" ? { value: o, label: o } : o));
  const q = query?.trim().toLowerCase();
  const shown = q ? all.filter((o) => `${o.label} ${o.hint ?? ""}`.toLowerCase().includes(q)) : [...all];
  if (search?.extra) shown.push(search.extra);
  const usable = !readOnly && !disabled && (!!search || all.length > 0);
  const visible = open && usable && (!!search || shown.length > 0);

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
    if (!search?.selected) setQuery(input().value);
  };
  const pick = (o: Option) => {
    setNativeValue(input(), o.text ?? o.value);
    onPick?.(o); // after onChange, which only sees the text
    input().focus();
    close();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!usable) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!visible) showAll();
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
      {search && <span className="pointer-events-none absolute inset-y-0 left-3 z-10 flex items-center text-ink-muted"><Icon name="search" /></span>}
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
          onChange?.(e);
          setQuery(e.target.value);
          setActive(-1);
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
        onClick={() => search && !visible && openSearch()}
        className={cn(usable && "pr-11", search && "pl-9")}
      />
      {search && usable && !!rest.value && (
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
      {!search && usable && (
        <button
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            input().focus();
            if (visible) close();
            else showAll();
          }}
          className={BUTTON}
        >
          <Icon name="arrowDown" />
        </button>
      )}
      {visible && (
        <OptionList
          anchor={box}
          listId={listId}
          options={shown}
          active={active}
          selected={search?.selected}
          onActive={setActive}
          onPick={pick}
          onClose={close}
          empty={search?.empty ?? ""}
        />
      )}
    </span>
  );
}
