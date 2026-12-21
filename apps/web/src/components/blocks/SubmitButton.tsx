"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/elements/Button";
import { ActionLoader } from "@/components/blocks/ActionLoader";

type Variant = "primary" | "secondary" | "danger";

/** Locked while its form is submitting so nothing is sent twice; shows the Jejak loader over the page. */
export function SubmitButton({ children, pendingLabel, variant = "primary", className, block, pending: forced }: {
  children: ReactNode;
  pendingLabel: string;
  variant?: Variant;
  className?: string;
  block?: boolean;
  /** For forms driven by useActionState, whose pending flag isn't visible to useFormStatus. */
  pending?: boolean;
}) {
  const { pending: submitting } = useFormStatus();
  const pending = forced ?? submitting;
  return (
    <Button type="submit" variant={variant} block={block} className={className} disabled={pending} aria-busy={pending || undefined}>
      {pending ? pendingLabel : children}
      <ActionLoader show={pending} message={pendingLabel} />
    </Button>
  );
}
