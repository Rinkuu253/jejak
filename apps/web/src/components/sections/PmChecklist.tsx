"use client";

import { Fragment, useActionState, useState, useTransition, type ReactNode } from "react";
import { feedbackAction, resultAction, type PmState } from "@/actions/maintenance";
import { Card } from "@/components/elements/Card";
import { Chip } from "@/components/elements/Chip";
import { Icon } from "@/components/elements/Icon";
import { TD, TH } from "@/components/sections/AssetTable";
import type { ChecklistItem } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { PM_RESULT_META } from "@/lib/labels";
import { cn } from "@/lib/cn";

const CHOICES = [
  ["ok", "Baik"],
  ["ng", "Masalah"],
  ["na", "N/A"],
] as const;

/** Checklist on the left; the right column starts with the guide for the selected item, then `aside` (findings, photos…). */
export function PmChecklist({ scheduleId, items, canWork, aside }: { scheduleId: string; items: ChecklistItem[]; canWork: boolean; aside?: ReactNode }) {
  const [state, run] = useActionState<PmState, FormData>(resultAction, {});
  const [, start] = useTransition();
  // Results picked here show at once; the server copy replaces them after revalidation.
  const [local, setLocal] = useState<Record<string, string>>({});
  const firstGuide = items.find((i) => i.guide && i.result?.result === "ng") ?? items.find((i) => i.guide) ?? items[0];
  const [guideFor, setGuideFor] = useState(firstGuide?.id);

  const resultOf = (i: ChecklistItem) => local[i.id] ?? i.result?.result ?? null;
  const counts = { ok: 0, ng: 0, todo: 0 };
  for (const i of items) {
    const r = resultOf(i);
    if (r === "ok") counts.ok++;
    else if (r === "ng") counts.ng++;
    else if (!r || r === "check") counts.todo++;
  }

  const pick = (item: ChecklistItem, result: string) => {
    setLocal((m) => ({ ...m, [item.id]: result }));
    const f = new FormData();
    f.set("id", scheduleId);
    f.set("itemId", item.id);
    f.set("result", result);
    start(() => run(f));
  };

  const selected = items.find((i) => i.id === guideFor);
  let lastGroup = "";

  return (
    <div className="flex flex-wrap items-start gap-5">
      <Card as="section" flush aria-labelledby="h-check" className="min-w-0 flex-[3_1_680px]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 id="h-check" className="t-section m-0 scroll-mt-5">Checklist</h2>
          <span className="t-label text-ink-muted">Baik {counts.ok} · Bermasalah {counts.ng} · Belum dicek {counts.todo}</span>
        </div>
        {state.error && <p role="alert" className="m-0 bg-danger-bg px-5 py-3 text-danger-fg">{state.error}</p>}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-[14px] leading-5 text-ink">
            <thead>
              <tr>
                <th scope="col" className={cn(TH, "w-10")}>#</th>
                <th scope="col" className={TH}>Item</th>
                <th scope="col" className={TH}>Cara cek</th>
                <th scope="col" className={TH}>Hasil</th>
                <th scope="col" className={cn(TH, "w-14")}><span className="sr-only">Panduan</span></th>
              </tr>
            </thead>
            <tbody>
              {items.map((it, n) => {
                const group = it.itemGroup !== lastGroup ? it.itemGroup : null;
                lastGroup = it.itemGroup;
                const r = resultOf(it);
                // Auto items without a toolkit result yet can still be checked by hand.
                const manual = it.checkType === "manual" || !it.result || it.result.source === "manual" || local[it.id];
                return (
                  <Fragment key={it.id}>
                    {group && (
                      <tr><td colSpan={5} className="border-b border-line-subtle bg-page px-4 py-2 font-semibold">{group}</td></tr>
                    )}
                    <tr id={`item-${it.id}`} className="group scroll-mt-24 target:bg-primary-soft">
                      <td className={cn(TD, "text-ink-muted")}>{n + 1}</td>
                      <td className={TD}>
                        {it.label}
                        {it.result?.value && <span className="block t-caption text-ink-muted">{it.result.value}</span>}
                        {it.result?.note && <span className="block t-caption text-ink-muted">Catatan: {it.result.note}</span>}
                      </td>
                      <td className={TD}><Chip tone={it.checkType === "auto" ? "neutral" : "accent"}>{it.checkType === "auto" ? "Otomatis" : "Manual"}</Chip></td>
                      <td className={TD}>
                        {manual && canWork ? (
                          <div role="radiogroup" aria-label={`Hasil ${it.label}`} className="inline-flex overflow-hidden rounded-md border border-line-control">
                            {CHOICES.map(([value, label]) => {
                              const on = r === value;
                              return (
                                <button
                                  key={value}
                                  type="button"
                                  role="radio"
                                  aria-checked={on}
                                  onClick={() => pick(it, value)}
                                  className={cn(
                                    "focus-ring h-9 min-w-14 cursor-pointer border-0 border-r border-line-subtle px-3 text-[13px] leading-[18px] font-medium last:border-r-0",
                                    on ? (value === "ng" ? "bg-warning-bg text-warning-fg" : "bg-primary-soft text-primary") : "bg-card text-ink",
                                  )}
                                >
                                  {label}
                                </button>
                              );
                            })}
                          </div>
                        ) : r ? (
                          <Chip tone={PM_RESULT_META[r]?.tone ?? "neutral"}>{PM_RESULT_META[r]?.label ?? r}</Chip>
                        ) : (
                          <Chip tone="neutral">Belum dicek</Chip>
                        )}
                      </td>
                      <td className={TD}>
                        <button
                          type="button"
                          aria-label={`Panduan: ${it.label}`}
                          aria-pressed={guideFor === it.id}
                          onClick={() => setGuideFor(it.id)}
                          className={cn("focus-ring flex size-9 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent hover:bg-primary-soft", guideFor === it.id ? "text-primary" : it.guide ? "text-ink" : "text-ink-muted")}
                        >
                          <Icon name="help" />
                        </button>
                      </td>
                    </tr>
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
      <div className="flex min-w-0 flex-[1_1_360px] flex-col gap-5">
        {selected && <GuidePanel key={selected.id} scheduleId={scheduleId} item={selected} index={items.indexOf(selected) + 1} />}
        {aside}
      </div>
    </div>
  );
}

function GuidePanel({ scheduleId, item, index }: { scheduleId: string; item: ChecklistItem; index: number }) {
  const [, run, pending] = useActionState<PmState, FormData>(feedbackAction, {});
  const [, start] = useTransition();
  const g = item.guide;
  const [vote, setVote] = useState<boolean | null>(g?.myVote ?? null);
  const send = (helpful: boolean) => {
    if (!g) return;
    setVote(helpful);
    const f = new FormData();
    f.set("id", scheduleId);
    f.set("articleId", g.articleId);
    f.set("versionId", g.versionId);
    f.set("helpful", String(helpful));
    start(() => run(f));
  };
  return (
    <Card as="section" aria-labelledby="h-guide" className="gap-3 border-primary">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="h-guide" className="t-section m-0 flex items-center gap-2">
          <span className="flex text-primary"><Icon name="book" /></span>Panduan · item {index}
        </h2>
        {g && <span className="t-caption text-ink-muted">Versi {g.version} · {formatDate(g.createdAt)}</span>}
      </div>
      <span className="t-strong">{g?.title ?? item.label}</span>
      {g ? (
        <>
          <p className="m-0 text-ink-muted">{g.summary}</p>
          {g.steps.length > 0 && (
            <ol className="m-0 flex flex-col gap-1 pl-5">
              {g.steps.map((s, i) => <li key={i} className="t-label">{s}</li>)}
            </ol>
          )}
          {(g.passCriteria || g.failCriteria) && (
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-md bg-success-bg px-3 py-2 text-success-fg">
                <span className="text-[12px] font-semibold tracking-[0.06em]">BAIK</span>
                <div className="t-label">{g.passCriteria ?? "—"}</div>
              </div>
              <div className="rounded-md bg-warning-bg px-3 py-2 text-warning-fg">
                <span className="text-[12px] font-semibold tracking-[0.06em]">MASALAH</span>
                <div className="t-label">{g.failCriteria ?? "—"}</div>
              </div>
            </div>
          )}
          {g.failAction && <div className="t-label"><b>Kalau bermasalah:</b> {g.failAction}</div>}
          <div className="flex flex-wrap items-center gap-2 border-t border-line-subtle pt-2">
            <span className="t-label text-ink-muted">Panduan ini membantu?</span>
            {[true, false].map((v) => (
              <button
                key={String(v)}
                type="button"
                aria-pressed={vote === v}
                disabled={pending}
                onClick={() => send(v)}
                className={cn(
                  "focus-ring inline-flex min-h-9 cursor-pointer items-center rounded-full border px-4 text-[14px] font-medium",
                  vote === v ? "border-ink bg-ink text-card" : "border-line-control bg-card text-ink",
                )}
              >
                {v ? "Ya" : "Kurang"}
              </button>
            ))}
          </div>
        </>
      ) : (
        <p className="m-0 text-ink-muted">Item ini belum punya panduan. Setelah ditulis di Panduan &amp; knowledge, panduannya muncul di sini untuk semua teknisi.</p>
      )}
    </Card>
  );
}
