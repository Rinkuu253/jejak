import type { ReactNode } from "react";
import { TONE_DOT, type Tone } from "@/lib/labels";

export function TimelineItem({ tone, title, when, children, meta }: { tone: Tone; title: string; when: string; children: ReactNode; meta?: string | null }) {
  const { dot, halo } = TONE_DOT[tone];
  return (
    <li className="flex gap-4">
      <div className="flex w-3.5 shrink-0 flex-col items-center">
        <span className="mt-[5px] size-3 rounded-full" style={{ background: dot, boxShadow: `0 0 0 4px ${halo}` }} />
        <span className="mt-1.5 w-0.5 flex-1 bg-line" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1 pb-[22px]">
        <div className="flex flex-wrap items-baseline gap-2.5">
          <b>{title}</b>
          <span className="t-label text-ink-muted">{when}</span>
        </div>
        <span>{children}</span>
        {meta && <span className="block t-caption text-ink-muted">{meta}</span>}
      </div>
    </li>
  );
}
