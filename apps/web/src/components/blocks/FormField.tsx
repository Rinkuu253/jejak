"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { FieldContext } from "@/lib/field-context";
import { formatDate } from "@/lib/format";

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

const isControl = (el: unknown): el is Control =>
  el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement;
const firstInvalid = (els: Iterable<Element>) => [...els].find((el): el is Control => isControl(el) && el.willValidate && !el.validity.valid);

function messageFor(el: Control, label: string) {
  const v = el.validity;
  const input = el instanceof HTMLInputElement ? el : null;
  if (v.valueMissing) {
    if (el instanceof HTMLSelectElement) return `${label} wajib dipilih.`;
    return input?.type === "file" ? "Pilih file dulu." : `${label} wajib diisi.`;
  }
  if (v.typeMismatch && input?.type === "email") return "Format email belum benar, mis. nama@contoh.com.";
  if (v.tooShort && !(el instanceof HTMLSelectElement)) return `Minimal ${el.minLength} karakter.`;
  if (v.rangeUnderflow && input) return input.type === "date" ? `Paling awal ${formatDate(input.min)}.` : `Minimal ${input.min}.`;
  if (v.rangeOverflow && input) return input.type === "date" ? `Paling akhir ${formatDate(input.max)}.` : `Maksimal ${input.max}.`;
  if (v.badInput) return input?.type === "number" ? "Isi dengan angka." : `${label} belum lengkap.`;
  if (v.stepMismatch) return "Isi dengan angka bulat.";
  return el.validationMessage;
}

/**
 * Label + control + hint. The red * comes from the control's own `required` (see .req-mark in globals.css), so it can't
 * disagree with what the form accepts. When the browser rejects the control on submit, the message shows here instead
 * of in the browser's bubble, and the first rejected field gets the focus.
 */
export function FormField({ label, hint, children, className, hideLabel }: { label: string; hint?: ReactNode; children: ReactNode; className?: string; hideLabel?: boolean }) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);

  const recheck = () => {
    const bad = box.current && firstInvalid(box.current.querySelectorAll("input, select, textarea"));
    setError(bad ? messageFor(bad, label) : null);
  };
  // The field may stop being required, or be replaced by another one, while its error is showing.
  useEffect(() => {
    if (error) recheck();
  });

  const onInvalid = (e: FormEvent) => {
    const el = e.target;
    if (!isControl(el)) return;
    e.preventDefault();
    setError(messageFor(el, label));
    if (el.form && firstInvalid(el.form.elements) !== el) return;
    // A dropdown's native select is hidden; its button is what the user sees.
    const target = el instanceof HTMLSelectElement ? (el.parentElement?.querySelector("button") ?? el) : el;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "center" });
  };

  const describedBy = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(" ") || undefined;

  return (
    <div ref={box} onInvalidCapture={onInvalid} onChange={() => error && recheck()} className={cn("flex min-w-0 flex-col gap-1", className)}>
      <label className="flex min-w-0 flex-col gap-1">
        <span className={hideLabel ? "sr-only" : "text-[13px] leading-[18px] font-medium"}>
          {label}
          <span aria-hidden="true" className="req-mark">*</span>
        </span>
        <FieldContext value={{ describedBy, invalid: !!error }}>{children}</FieldContext>
      </label>
      {error && <span id={`${id}-error`} role="alert" className="text-[12px] leading-4 font-medium text-danger-fg">{error}</span>}
      {hint && <span id={`${id}-hint`} className="text-[12px] leading-4 text-ink-muted">{hint}</span>}
    </div>
  );
}

/** Explains the *; hidden when the form has nothing required (or is read-only). */
export function RequiredNote({ className }: { className?: string }) {
  return <p className={cn("req-note t-caption m-0 text-ink-muted", className)}><span className="text-danger-fg">*</span> wajib diisi</p>;
}
