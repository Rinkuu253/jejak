"use client";

import { useActionState, useTransition, type FormEvent } from "react";

/**
 * Like useActionState, but submits through a transition instead of <form action>,
 * so React doesn't reset the fields when the API rejects the input.
 */
export function useFormAction<S extends object>(action: (state: S, data: FormData) => Promise<S>, initial: S) {
  const [state, run] = useActionState<S, FormData>(action as (s: Awaited<S>, d: FormData) => Promise<S>, initial as Awaited<S>);
  const [pending, start] = useTransition();
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    start(() => run(data));
  };
  return [state, onSubmit, pending] as const;
}
