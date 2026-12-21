"use client";

import { useState, type InputHTMLAttributes } from "react";
import { Icon } from "@/components/elements/Icon";
import { Input } from "@/components/elements/Input";
import { cn } from "@/lib/cn";

/** Password input with the show/hide toggle inside the field. */
export function PasswordField({ className, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [shown, setShown] = useState(false);
  return (
    <span className="relative block">
      <Input type={shown ? "text" : "password"} autoComplete="current-password" {...rest} className={cn("pr-[52px]", className)} />
      <button
        type="button"
        onClick={() => setShown((v) => !v)}
        aria-label={shown ? "Sembunyikan password" : "Tampilkan password"}
        aria-pressed={shown}
        className="focus-ring absolute top-1/2 right-1.5 flex size-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent text-ink-muted hover:bg-page hover:text-ink"
      >
        <Icon name={shown ? "eyeOff" : "eye"} size={18} />
      </button>
    </span>
  );
}
