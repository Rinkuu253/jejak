"use client";

import { useActionState } from "react";
import type { FormState } from "@/actions/master";
import { Button } from "@/components/elements/Button";
import { ActionLoader } from "@/components/blocks/ActionLoader";
import { FormMessage } from "@/components/blocks/FormMessage";

/** Own form (so it can sit next to an edit form) with a browser confirm before deleting. */
export function DeleteButton({ action, id, label, confirmText, back }: { action: (s: FormState, f: FormData) => Promise<FormState | void>; id: string; label: string; confirmText: string; back?: string }) {
  const [state, run, pending] = useActionState(async (s: FormState, f: FormData) => (await action(s, f)) ?? {}, {} as FormState);
  return (
    <form
      action={run}
      onSubmit={(e) => {
        if (!confirm(confirmText)) e.preventDefault();
      }}
      className="flex flex-col gap-2"
    >
      <input type="hidden" name="id" value={id} />
      {back && <input type="hidden" name="back" value={back} />}
      <FormMessage state={state} />
      <Button type="submit" variant="danger" disabled={pending} className="self-start">{pending ? "Menghapus…" : label}</Button>
      <ActionLoader show={pending} message="Menghapus…" />
    </form>
  );
}
