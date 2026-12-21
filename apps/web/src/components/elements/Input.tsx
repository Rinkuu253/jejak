import type { InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

const CONTROL =
  "focus-ring box-border w-full rounded-md border border-line-control bg-card px-3 text-[14px] leading-5 text-ink placeholder:text-ink-muted";

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(CONTROL, "h-[var(--control-height)]", className)} {...rest} />;
}

export function Select({ className, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cn(CONTROL, "h-[var(--control-height)]", className)} {...rest} />;
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(CONTROL, "min-h-24 resize-y py-3", className)} {...rest} />;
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
