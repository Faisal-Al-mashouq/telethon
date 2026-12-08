import { cn } from "@/lib/cn";
import { easeOut } from "../lanes";

export const COUNT_UP_MS = 600;

/**
 * A hero figure that counts up from zero when its frame starts (600 ms, ease-out), tabular so it
 * never jitters. Under reduced motion, or once settled, it shows the value at once.
 */
export function BigNumber({
  value,
  format,
  reveal,
  motion,
  durationMs = COUNT_UP_MS,
  className,
}: {
  value: number;
  format: (value: number) => string;
  /** Ms since the frame (or build) started showing; Infinity once settled. */
  reveal: number;
  motion: boolean;
  durationMs?: number;
  className?: string;
}) {
  const progress = motion ? easeOut(reveal, durationMs) : 1;
  const raw = value * progress;
  const shown = Number.isInteger(value) ? Math.round(raw) : raw;
  return (
    <span
      data-big-number
      // leading-none goes after the size: tailwind-merge drops a leading class that comes before a
      // text-[size] one, and the inherited 22 px line box let the figure run over its label.
      className={cn("tabular font-semibold", className, "leading-none")}
    >
      {format(progress === 1 ? value : shown)}
    </span>
  );
}
