import type { HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

interface Props extends HTMLAttributes<HTMLElement> {
  /** Removes padding so tables / lists can run edge to edge. */
  flush?: boolean;
  as?: "div" | "section" | "aside";
}

export function Card({ flush, as: Tag = "div", className, ...rest }: Props) {
  return (
    <Tag
      className={cn(
        "box-border flex min-w-0 flex-col rounded-lg border border-line bg-card",
        flush ? "gap-0 overflow-hidden" : "gap-3 p-5",
        className,
      )}
      {...rest}
    />
  );
}
