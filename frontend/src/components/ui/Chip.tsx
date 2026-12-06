import type { HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export type Tone =
  "neutral" | "accent" | "agg" | "danger" | "warning" | "success" | "ink";

const tones: Record<Tone, string> = {
  neutral: "border-line bg-sunk text-fg-muted",
  accent: "border-accent-line bg-accent-soft text-accent-fg",
  agg: "border-agg-line bg-agg-soft text-agg-fg",
  danger: "border-danger-line bg-danger-soft text-danger-fg",
  warning: "border-warning-line bg-warning-soft text-warning-fg",
  success: "border-success-line bg-success-soft text-success-fg",
  ink: "border-ink-line bg-ink-raised text-ink-fg",
};

const dots: Record<Tone, string> = {
  neutral: "bg-fg-subtle",
  accent: "bg-accent",
  agg: "bg-agg",
  danger: "bg-danger",
  warning: "bg-warning",
  success: "bg-success",
  ink: "bg-ink-fg-muted",
};

export interface ChipProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: Tone;
  dot?: boolean;
  size?: "sm" | "md";
}

export function Chip({
  tone = "neutral",
  dot,
  size = "sm",
  className,
  children,
  ...props
}: ChipProps) {
  return (
    <span
      data-tone={tone}
      className={cn(
        "inline-flex max-w-full shrink-0 items-center gap-1.5 rounded-sm border font-medium whitespace-nowrap",
        size === "sm" ? "h-5 px-1.5 text-xs" : "h-6 px-2 text-sm",
        tones[tone],
        className,
      )}
      {...props}
    >
      {dot && (
        <span
          aria-hidden="true"
          className={cn("size-1.5 shrink-0 rounded-full", dots[tone])}
        />
      )}
      <span className="truncate">{children}</span>
    </span>
  );
}
