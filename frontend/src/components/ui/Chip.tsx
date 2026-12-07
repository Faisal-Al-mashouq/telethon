import type { HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export type Tone =
  "neutral" | "accent" | "agg" | "danger" | "warning" | "success" | "ink";

const tones: Record<Tone, string> = {
  neutral: "bg-sunk text-fg-muted",
  accent: "bg-accent-soft text-accent-fg",
  agg: "bg-agg-soft text-agg-fg",
  danger: "bg-danger-soft text-danger-fg",
  warning: "bg-warning-soft text-warning-fg",
  success: "bg-success-soft text-success-fg",
  ink: "bg-sunk text-fg",
};

const plainText: Record<Tone, string> = {
  neutral: "text-fg-muted",
  accent: "text-accent-fg",
  agg: "text-agg-fg",
  danger: "text-danger-fg",
  warning: "text-warning-fg",
  success: "text-success-fg",
  ink: "text-fg",
};

const dots: Record<Tone, string> = {
  neutral: "bg-fg-subtle",
  accent: "bg-accent",
  agg: "bg-agg",
  danger: "bg-danger",
  warning: "bg-warning",
  success: "bg-success",
  ink: "bg-fg-subtle",
};

export interface ChipProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: Tone;
  dot?: boolean;
  size?: "sm" | "md";
  /** No fill: the tone lives in the dot and the text. For list rows and meta lines. */
  plain?: boolean;
}

export function Chip({
  tone = "neutral",
  dot,
  size = "sm",
  plain = false,
  className,
  children,
  ...props
}: ChipProps) {
  return (
    <span
      data-tone={tone}
      className={cn(
        "inline-flex max-w-full shrink-0 items-center gap-1.5 rounded-sm font-medium whitespace-nowrap",
        plain
          ? cn(
              "gap-1.5",
              size === "sm" ? "text-xs" : "text-sm",
              plainText[tone],
            )
          : cn(
              size === "sm" ? "h-5 px-1.5 text-xs" : "h-6 px-2 text-sm",
              tones[tone],
            ),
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
