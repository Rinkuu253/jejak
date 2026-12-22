import type { ReactNode } from "react";
import { RequiredNote } from "@/components/blocks/FormField";

/** Titled group of fields on a detail or form page. */
export function FormSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 border-t border-line-subtle pt-6 first:border-t-0 first:pt-0">
      <h2 className="t-section m-0">{title}</h2>
      {children}
    </section>
  );
}

/** Save / cancel row at the bottom of a form card. */
export function FormFooter({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line-subtle pt-5">
      <RequiredNote className="mr-auto" />
      {children}
    </div>
  );
}
