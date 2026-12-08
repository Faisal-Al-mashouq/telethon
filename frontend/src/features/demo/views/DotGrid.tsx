import { cn } from "@/lib/cn";
import { DOT_COUNT, GRID, dotState, type DotState } from "../dotOrder";
import { easeOut } from "../lanes";

/** How long the failing dots take to fill when the incident first shows. */
export const FILL_MS = 1200;

const tone: Record<DotState, string> = {
  idle: "bg-line-strong/60",
  failing: "bg-danger",
  verified: "bg-success",
  toPerson: "bg-warning",
};

/**
 * One dot per affected customer: 24 × 13 = 312. Failing ones fill in detection order over 1.2 s
 * (at once under reduced motion); verified ones turn green from the front, the ones handed to a
 * person amber from the back.
 */
export function DotGrid({
  failing,
  verified = 0,
  toPerson = 0,
  reveal,
  motion,
  label,
}: {
  failing: number;
  verified?: number;
  toPerson?: number;
  /** Ms since the frame started showing (Infinity: settled). */
  reveal: number;
  motion: boolean;
  label: string;
}) {
  const shown = motion
    ? Math.round(Math.min(failing, DOT_COUNT) * easeOut(reveal, FILL_MS))
    : Math.min(failing, DOT_COUNT);
  const counts = { failing: shown, verified, toPerson };
  return (
    <div
      role="img"
      aria-label={label}
      data-dot-grid
      className="grid w-fit shrink-0 gap-2"
      style={{ gridTemplateColumns: `repeat(${GRID.cols}, 24px)` }}
    >
      {Array.from({ length: DOT_COUNT }, (_, i) => {
        const state = dotState(i, counts);
        return (
          <span
            key={i}
            data-state={state}
            className={cn(
              "size-6 rounded-full transition-colors duration-500",
              tone[state],
            )}
          />
        );
      })}
    </div>
  );
}
