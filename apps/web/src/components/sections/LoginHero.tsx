"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { BrandLockup } from "@/components/blocks/BrandLockup";
import { Chip } from "@/components/elements/Chip";
import { Icon } from "@/components/elements/Icon";

// A 4 × 3 sliding puzzle. Rule: a tile only slides one cell into an empty cell; every sequence ends back home.
const TILES = [
  { id: "b1", w: 2, fill: "var(--primary)" },
  { id: "p1", w: 1, fill: "var(--accent)" },
  { id: "l1", w: 1, fill: "var(--primary-soft)" },
  { id: "p2", w: 1, fill: "var(--accent)" },
  { id: "b2", w: 2, fill: "var(--primary)" },
  { id: "l2", w: 1, fill: "var(--accent-soft)" },
] as const;
type Id = (typeof TILES)[number]["id"];
type Pos = Record<Id, [number, number]>;
type Move = [Id, number, number];
type Squash = "h" | "v" | "bump";

const WIDTH = Object.fromEntries(TILES.map((t) => [t.id, t.w])) as Record<Id, number>;
const HOME: Pos = { b1: [0, 0], p1: [2, 0], l1: [3, 0], p2: [0, 1], b2: [1, 1], l2: [3, 1] };
const SCRAMBLE: Move[] = [["l2", 0, 1], ["b2", 1, 0], ["p2", 0, 1], ["b1", 0, 1], ["p1", -1, 0], ["l1", -1, 0], ["l2", -1, 0], ["p2", 1, 0], ["p1", -1, 0]];
const DUCK: Move[] = [["p2", 0, 1], ["b2", 0, 1], ["l2", 0, 1], ["p1", 0, 1]];
const DIRS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const EASE = "cubic-bezier(0.34, 1.56, 0.64, 1)";
const SQUASH: Record<Squash, string> = { h: "scale(1.08, 0.92)", v: "scale(0.92, 1.08)", bump: "scale(1.08)" };

function canMove(pos: Pos, id: Id, dx: number, dy: number) {
  const w = WIDTH[id];
  const nx = pos[id][0] + dx;
  const ny = pos[id][1] + dy;
  if (nx < 0 || ny < 0 || nx + w > 4 || ny > 2) return false;
  return TILES.every((t) => t.id === id || pos[t.id][1] !== ny || !(nx < pos[t.id][0] + t.w && pos[t.id][0] < nx + w));
}
const isHome = (pos: Pos) => TILES.every((t) => pos[t.id][0] === HOME[t.id][0] && pos[t.id][1] === HOME[t.id][1]);

/** Applies a move and keeps the path back home (undoing a move pops it instead of pushing). */
function step(pos: Pos, hist: Move[], m: Move): { pos: Pos; hist: Move[] } | null {
  const [id, dx, dy] = m;
  if (!canMove(pos, id, dx, dy)) return null;
  const next = { ...pos, [id]: [pos[id][0] + dx, pos[id][1] + dy] } as Pos;
  const top = hist[hist.length - 1];
  let h = top && top[0] === id && top[1] === -dx && top[2] === -dy ? hist.slice(0, -1) : [...hist, m];
  if (isHome(next)) h = [];
  return { pos: next, hist: h };
}
const scrambled = SCRAMBLE.reduce((s, m) => step(s.pos, s.hist, m) ?? s, { pos: HOME, hist: [] as Move[] });

export interface LoginHeroHandle {
  typing(): void;
  passwordFocus(on: boolean): void;
  fail(): void;
  /** Tidy up and ripple; resolves when the celebration is done. */
  succeed(): Promise<void>;
}

type Item = { m: Move; ms: number } | { done: () => void };

export const LoginHero = forwardRef<LoginHeroHandle>(function LoginHero(_, ref) {
  const [pos, setPos] = useState<Pos>(scrambled.pos);
  const [squash, setSquash] = useState<Partial<Record<Id, Squash>>>({});
  const [shake, setShake] = useState(0);
  const [toast, setToast] = useState(false);
  const s = useRef({
    pos: scrambled.pos,
    hist: scrambled.hist,
    queue: [] as Item[],
    busy: false,
    mode: "intro" as "intro" | "idle" | "password" | "success",
    pauseUntil: 0,
    userMoves: 0,
    bump: 0,
    reduced: false,
    timers: new Set<ReturnType<typeof setTimeout>>(),
  }).current;

  const later = useCallback((fn: () => void, ms: number) => {
    const id = setTimeout(() => {
      s.timers.delete(id);
      fn();
    }, ms);
    s.timers.add(id);
  }, [s]);

  const doSquash = useCallback((id: Id, kind: Squash) => {
    if (s.reduced) return;
    setSquash((q) => ({ ...q, [id]: kind }));
    later(() => setSquash((q) => (q[id] === kind ? { ...q, [id]: undefined } : q)), kind === "bump" ? 150 : 190);
  }, [later, s]);

  const apply = useCallback((m: Move) => {
    const r = step(s.pos, s.hist, m);
    if (!r) return false;
    s.pos = r.pos;
    s.hist = r.hist;
    setPos(r.pos);
    doSquash(m[0], m[1] !== 0 ? "h" : "v");
    return true;
  }, [doSquash, s]);

  const pump = useCallback(() => {
    const item = s.queue.shift();
    if (!item) {
      s.busy = false;
      return;
    }
    s.busy = true;
    if ("done" in item) {
      item.done();
      pump();
      return;
    }
    apply(item.m);
    if (item.ms > 0) later(pump, item.ms);
    else pump();
  }, [apply, later, s]);

  const enqueue = useCallback((moves: Move[], ms: number, done?: () => void) => {
    for (const m of moves) s.queue.push({ m, ms: s.reduced ? 0 : ms });
    if (done) s.queue.push({ done });
    if (!s.busy) pump();
  }, [pump, s]);

  const homeMoves = useCallback((): Move[] => [...s.hist].reverse().map(([id, dx, dy]) => [id, -dx, -dy]), [s]);

  const legal = useCallback((avoidUndo: boolean) => {
    const top = s.hist[s.hist.length - 1];
    const out: Move[] = [];
    for (const t of TILES) {
      for (const [dx, dy] of DIRS) {
        if (avoidUndo && top && top[0] === t.id && top[1] === -dx && top[2] === -dy) continue;
        if (canMove(s.pos, t.id, dx, dy)) out.push([t.id, dx, dy]);
      }
    }
    return out;
  }, [s]);

  useEffect(() => {
    s.reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (s.reduced) {
      s.pos = HOME;
      s.hist = [];
      s.mode = "idle";
      setPos(HOME);
    } else {
      // Shuffled on load, then the tiles slide home one at a time.
      later(() => enqueue(homeMoves(), 480, () => (s.mode = "idle")), 700);
    }
    // Every ~5 s one tile drifts into a free cell, never more than 5 steps from home.
    const idle = setInterval(() => {
      if (s.reduced || s.mode !== "idle" || s.busy || Date.now() < s.pauseUntil) return;
      if (s.hist.length >= 5) return enqueue(homeMoves().slice(0, 1), 520);
      const opts = legal(true);
      if (opts.length) enqueue([opts[Math.floor(Math.random() * opts.length)]], 520);
    }, 5000);
    const timers = s.timers;
    return () => {
      clearInterval(idle);
      timers.forEach(clearTimeout);
      timers.clear();
    };
  }, [enqueue, homeMoves, later, legal, s]);

  useImperativeHandle(ref, () => ({
    typing() {
      if (s.mode !== "idle" && s.mode !== "password") return;
      doSquash(TILES[s.bump % TILES.length].id, "bump");
      s.bump += 1;
    },
    passwordFocus(on) {
      if (s.mode === "intro" || s.mode === "success") return;
      if (on) {
        // The purple tiles duck to the bottom row: no peeking.
        s.mode = "password";
        s.queue = [];
        enqueue([...homeMoves(), ...DUCK], 240);
      } else if (s.mode === "password") {
        s.mode = "idle";
        s.queue = [];
        enqueue(homeMoves(), 240);
      }
    },
    fail() {
      if (s.reduced) return;
      [-12, 12, -9, 9, -5, 5, 0].forEach((x, i) => later(() => setShake(x), i * 55));
      const opts = legal(false);
      if (opts.length) later(() => enqueue([opts[Math.floor(Math.random() * opts.length)]], 300), 400);
    },
    succeed() {
      return new Promise<void>((resolve) => {
        s.mode = "success";
        s.queue = [];
        enqueue(homeMoves(), 200, () => {
          TILES.forEach((t, i) => later(() => doSquash(t.id, "bump"), i * 80));
          later(resolve, s.reduced ? 0 : 900);
        });
      });
    },
  }), [doSquash, enqueue, homeMoves, later, legal, s]);

  const slide = (id: Id) => {
    if (s.mode !== "idle") return;
    s.pauseUntil = Date.now() + 9000;
    // Prefer the direction that brings the tile closer to its home cell.
    const dirs = [...DIRS].sort(
      (a, b) =>
        Math.abs(s.pos[id][0] + a[0] - HOME[id][0]) + Math.abs(s.pos[id][1] + a[1] - HOME[id][1]) -
        (Math.abs(s.pos[id][0] + b[0] - HOME[id][0]) + Math.abs(s.pos[id][1] + b[1] - HOME[id][1])),
    );
    for (const [dx, dy] of dirs) {
      if (apply([id, dx, dy])) {
        s.userMoves += 1;
        if (isHome(s.pos) && s.userMoves >= 2) {
          s.userMoves = 0;
          setToast(true);
          later(() => setToast(false), 3500);
        }
        return;
      }
    }
    doSquash(id, "bump");
  };

  const motion = s.reduced ? "none" : `left 480ms ${EASE}, top 480ms ${EASE}, transform 170ms ease-out`;

  return (
    <section aria-label="Jejak" className="box-border flex min-h-[560px] flex-[1_1_480px] flex-col gap-10 bg-nav p-[60px] text-nav-ink">
      <BrandLockup large sub="Riwayat aset IT" />
      <div className="flex flex-auto flex-col justify-center gap-5">
        <div
          aria-hidden="true"
          className="relative aspect-[420/310] w-[min(420px,100%)]"
          style={{ transform: `translateX(${shake}px)`, transition: "transform 55ms linear" }}
        >
          {TILES.map((t) => (
            <button
              key={t.id}
              type="button"
              tabIndex={-1}
              onClick={() => slide(t.id)}
              className="absolute cursor-pointer rounded-2xl border-0 p-0 hover:brightness-[1.07]"
              style={{
                left: `${((pos[t.id][0] * 110) / 420) * 100}%`,
                top: `${((pos[t.id][1] * 110) / 310) * 100}%`,
                width: `${((t.w * 90 + (t.w - 1) * 20) / 420) * 100}%`,
                height: `${(90 / 310) * 100}%`,
                background: t.fill,
                transform: squash[t.id] ? SQUASH[squash[t.id]!] : "scale(1)",
                transition: motion,
              }}
            />
          ))}
        </div>
        <div role="status" className="min-h-7">
          {toast && (
            <Chip tone="success" className="px-2.5 py-[5px] text-[13px] leading-[18px]">
              <Icon name="check" size={14} strokeWidth={2.5} />
              Rapi. Semua aset kembali ke tempatnya.
            </Chip>
          )}
        </div>
      </div>
      <div className="flex max-w-[540px] flex-col gap-2.5">
        <p className="m-0 text-[34px] leading-[42px] font-semibold text-on-nav">Semua aset IT, tercatat rapi per unit.</p>
        <p className="m-0 text-[16px] leading-6 text-nav-ink">Siapa yang pakai, di mana, dan apa saja yang pernah terjadi pada setiap perangkat.</p>
      </div>
    </section>
  );
});
