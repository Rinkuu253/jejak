import Link from "@/components/elements/Link";
import type { ButtonHTMLAttributes, ComponentProps } from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "ghost" | "danger";

const VARIANTS: Record<Variant, string> = {
  primary: "border-transparent bg-primary text-on-primary hover:bg-primary-hover hover:text-on-primary",
  secondary: "bg-card text-ink border-line-control hover:bg-page hover:text-ink",
  ghost: "border-transparent bg-transparent text-primary hover:bg-primary-soft",
  danger: "bg-card text-danger-fg border-danger-fg",
};

interface Shape { variant?: Variant; block?: boolean; icon?: boolean; className?: string }

export const buttonClass = ({ variant = "secondary", block, icon, className }: Shape) =>
  cn(
    "focus-ring box-border inline-flex h-[var(--control-height)] cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md border text-[14px] leading-5 font-medium no-underline disabled:cursor-not-allowed disabled:opacity-50",
    icon ? "w-[var(--control-height)] p-0" : "px-4",
    block && "w-full",
    VARIANTS[variant],
    className,
  );

export function Button({ variant, block, icon, className, type = "button", ...rest }: Shape & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type={type} className={buttonClass({ variant, block, icon, className })} {...rest} />;
}

export function ButtonLink({ variant, block, icon, className, ...rest }: Shape & ComponentProps<typeof Link>) {
  return <Link className={buttonClass({ variant, block, icon, className })} {...rest} />;
}
