"use client";

import type { InputHTMLAttributes, TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { CONTROL } from "@/lib/control";
import { useFieldProps } from "@/lib/field-context";

export { Select } from "@/components/elements/Select";

/** Centres the browser's file button in the field and makes it look like ours. */
const FILE =
  "cursor-pointer py-[5px] pl-1.5 file:mr-3 file:h-8 file:cursor-pointer file:rounded-sm file:border-0 file:bg-primary-soft file:px-3 file:text-[13px] file:font-medium file:text-primary";

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...useFieldProps()} className={cn(CONTROL, "h-[var(--control-height)]", rest.type === "file" && FILE, className)} {...rest} />;
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...useFieldProps()} className={cn(CONTROL, "min-h-24 resize-y py-3", className)} {...rest} />;
}

export function Checkbox({ label, className, ...rest }: { label: string } & Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  return (
    <label className={cn("inline-flex min-h-[var(--control-height)] cursor-pointer items-center gap-2", className)}>
      <input type="checkbox" className="focus-ring m-0 size-5 cursor-pointer accent-primary" {...rest} />
      <span>{label}</span>
    </label>
  );
}

export function Radio({ label, className, ...rest }: { label: string } & Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  return (
    <label className={cn("inline-flex min-h-[var(--control-height)] cursor-pointer items-center gap-2", className)}>
      <input type="radio" className="focus-ring m-0 size-5 cursor-pointer accent-primary" {...rest} />
      <span>{label}</span>
    </label>
  );
}
