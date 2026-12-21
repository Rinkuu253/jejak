import type { ReactNode } from "react";

/** One tile has "fallen": same gesture as a wrong password on the login page. */
export function ErrorState({ title, message, action }: { title: string; message: string; action?: ReactNode }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-4 rounded-lg bg-danger-bg p-4 text-danger-fg">
      <span aria-hidden="true" className="relative h-10 w-12 shrink-0">
        <span className="absolute top-0 left-0 h-[13px] w-[30px] rounded-[3.4px] bg-primary" />
        <span className="absolute top-0 left-[34px] size-[13px] rounded-[3.4px] bg-accent" />
        <span className="absolute top-[17px] left-0 size-[13px] rounded-[3.4px] bg-accent" />
        <span className="absolute top-[26px] left-5 h-[13px] w-[30px] rotate-[8deg] rounded-[3.4px] bg-primary" />
      </span>
      <div className="flex min-w-[200px] flex-1 flex-col">
        <span className="t-strong">{title}</span>
        <span className="t-label">{message}</span>
      </div>
      {action}
    </div>
  );
}
