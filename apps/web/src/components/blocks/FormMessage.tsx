import type { FormState } from "@/actions/master";

export function FormMessage({ state }: { state: FormState }) {
  if (state.error) return <p role="alert" className="m-0 rounded-md bg-danger-bg px-4 py-3 text-danger-fg">{state.error}</p>;
  if (state.notice) return <p role="status" className="m-0 rounded-md bg-success-bg px-4 py-3 break-all text-success-fg">{state.notice}</p>;
  return null;
}
