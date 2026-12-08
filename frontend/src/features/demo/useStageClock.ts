"use client";

import { useEffect, useState } from "react";

/** How often the stage's clock ticks between animations: timers and live counts still move. */
export const SLOW_TICK_MS = 250;

/**
 * The stage's own clock. Every animation is a pure function of `now`, so while one runs (`fast`)
 * the clock ticks every frame; otherwise four times a second, enough for live counts and timers.
 */
export function useStageClock(fast: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!fast) {
      const id = setInterval(() => setNow(Date.now()), SLOW_TICK_MS);
      return () => clearInterval(id);
    }
    let frame = requestAnimationFrame(function tick() {
      setNow(Date.now());
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [fast]);
  return now;
}
