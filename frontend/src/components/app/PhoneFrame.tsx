"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useNow } from "@/store/clock";

const riyadhClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Riyadh",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** "14:05" in Riyadh, Western digits whatever the page language, as a Saudi phone shows it. */
export function riyadhTime(at: number): string {
  return riyadhClock.format(at);
}

/**
 * Class sets for the two variants, spelled out in full so Tailwind sees every class. "md": below
 * md every wrapper is `display: contents` and the device parts are hidden, so the page renders
 * exactly as it would with no frame. "always": the device at every size (the demo stage).
 */
const variants = {
  md: {
    backdrop:
      "contents md:flex md:min-h-[calc(100dvh-var(--presenter-h))] md:flex-col md:items-center md:justify-center md:gap-4 md:bg-[radial-gradient(ellipse_at_center,var(--color-surface)_0%,var(--color-canvas)_70%)] md:py-6",
    device:
      "contents md:relative md:block md:aspect-[414/892] md:h-[min(892px,calc(100dvh-var(--presenter-h)-4.5rem))] md:rounded-[56px] md:bg-ink md:p-3 md:shadow-frame",
    screen:
      "contents md:relative md:flex md:h-full md:flex-col md:overflow-hidden md:rounded-[44px] md:bg-canvas md:pt-[var(--safe-top)] md:pb-[var(--safe-bottom)] md:[--safe-bottom:34px] md:[--safe-top:47px]",
    part: "hidden md:flex",
    caption: "hidden md:block",
  },
  always: {
    backdrop: "flex flex-col items-center justify-center gap-4",
    device:
      "relative block aspect-[414/892] h-[var(--phone-h,100%)] shrink-0 rounded-[56px] bg-ink p-3 shadow-frame",
    screen:
      "relative flex h-full flex-col overflow-hidden rounded-[44px] bg-canvas pt-[var(--safe-top)] pb-[var(--safe-bottom)] [--safe-bottom:34px] [--safe-top:47px]",
    part: "flex",
    caption: "block",
  },
} as const;

/** Signal bars, "5G" and a battery: decoration only. */
function StatusIcons() {
  return (
    <span className="flex items-center gap-1.5" dir="ltr">
      <svg viewBox="0 0 18 12" className="h-3 w-[18px]" fill="currentColor">
        <rect x="0" y="8" width="3" height="4" rx="1" />
        <rect x="5" y="5.5" width="3" height="6.5" rx="1" />
        <rect x="10" y="3" width="3" height="9" rx="1" />
        <rect x="15" y="0" width="3" height="12" rx="1" />
      </svg>
      <span className="text-[13px] leading-none font-semibold">5G</span>
      <svg viewBox="0 0 27 13" className="h-[13px] w-[27px]" fill="none">
        <rect
          x="0.5"
          y="0.5"
          width="23"
          height="12"
          rx="3.5"
          stroke="currentColor"
          opacity="0.4"
        />
        <rect x="2" y="2" width="17" height="9" rx="2" fill="currentColor" />
        <path
          d="M25 4.5v4c.8-.3 1.5-1.1 1.5-2s-.7-1.7-1.5-2z"
          fill="currentColor"
          opacity="0.5"
        />
      </svg>
    </span>
  );
}

/**
 * A phone around a customer screen, so a laptop or a projector shows the chat the way a customer
 * holds it. The device: a 390 × 844 screen, a 12 px bezel, the dynamic island and the home
 * indicator. The screen pads its content by `--safe-top` and `--safe-bottom`; content keeps its own
 * `env(safe-area-inset-*)` padding, which is 0 on a desktop.
 */
export function PhoneFrame({
  children,
  frameFrom = "md",
  caption,
  className,
}: {
  children: ReactNode;
  /** "md": no frame below md (the page renders exactly as without one); "always": the stage. */
  frameFrom?: "md" | "always";
  /** Small caption under the device, e.g. "Customer's phone". */
  caption?: string;
  /** Extra classes for the outer wrapper. The stage sizes the device with `[--phone-h:720px]`. */
  className?: string;
}) {
  const v = variants[frameFrom];
  const now = useNow();
  return (
    <div data-phone-frame={frameFrom} className={cn(v.backdrop, className)}>
      <div data-phone-device className={cn(v.device, "min-h-0")}>
        <div data-phone-screen className={v.screen}>
          <div
            aria-hidden
            data-phone-status
            className={cn(
              v.part,
              "absolute inset-x-0 top-0 z-20 h-[47px] items-center justify-between ps-8 pe-7 pt-1 text-fg",
            )}
          >
            {/* The time is the browser's; it renders after mount so the server's HTML never disagrees. */}
            <span className="tabular text-[15px] font-semibold" dir="ltr">
              {now > 0 ? riyadhTime(now) : ""}
            </span>
            <StatusIcons />
          </div>
          <span
            aria-hidden
            data-phone-island
            className={cn(
              v.part,
              "absolute inset-x-0 top-[11px] z-30 mx-auto h-[37px] w-[126px] rounded-full bg-black",
            )}
          />
          {children}
          <span
            aria-hidden
            data-phone-home
            className={cn(
              v.part,
              "absolute inset-x-0 bottom-2 z-30 mx-auto h-[5px] w-[134px] rounded-full bg-fg/80",
            )}
          />
        </div>
      </div>
      {caption && (
        <p className={cn(v.caption, "text-sm text-fg-muted")}>{caption}</p>
      )}
    </div>
  );
}
