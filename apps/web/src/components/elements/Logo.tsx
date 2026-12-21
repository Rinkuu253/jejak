import { cn } from "@/lib/cn";

type Tone = "brand" | "soft" | "onPrimary";

const COLORS: Record<Tone, { long: string; short: string }> = {
  brand: { long: "var(--primary)", short: "var(--accent)" },
  soft: { long: "var(--primary-soft)", short: "var(--accent-soft)" },
  onPrimary: { long: "#ffffff", short: "rgba(255,255,255,.7)" },
};

// The "bata" mark: four tiles, long-short / short-long. Proportions from the brand board (52 px wide master).
const TILES = [
  { x: 0, y: 0, w: 33.56, kind: "long" },
  { x: 36.88, y: 0, w: 15.12, kind: "short" },
  { x: 0, y: 18.44, w: 15.12, kind: "short" },
  { x: 18.44, y: 18.44, w: 33.56, kind: "long" },
] as const;
const MASTER = 52;

interface Props {
  /** Width in px; height follows the mark's ratio. */
  size?: number;
  /** Tiles bounce in turn: used for loading states. */
  ripple?: boolean;
  tone?: Tone;
  /** Accessible name; omit when the mark sits next to the word "Jejak". */
  label?: string;
  className?: string;
}

export function Logo({ size = 36, ripple, tone = "brand", label, className }: Props) {
  const k = size / MASTER;
  const c = COLORS[tone];
  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn("relative inline-block shrink-0", className)}
      style={{ width: size, height: 33.56 * k }}
    >
      {TILES.map((t, i) => (
        <span
          key={i}
          className={cn("absolute", ripple && "jj-ripple")}
          style={{
            left: t.x * k,
            top: t.y * k,
            width: t.w * k,
            height: 15.12 * k,
            borderRadius: 3.93 * k,
            background: c[t.kind],
            animationDelay: `${i * 0.12}s`,
          }}
        />
      ))}
    </span>
  );
}
