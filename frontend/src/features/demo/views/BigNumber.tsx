"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { easeOut } from "../lanes";

export const COUNT_UP_MS = 600;

/**
 * The font size (px) at which `text` fits the box `el` sits in, or undefined when it fits at its
 * own size. Measured on a hidden copy holding the final figure, so a count-up never resizes.
 */
function fitFontPx(el: HTMLElement, text: string): number | undefined {
  const box = el.parentElement;
  if (!box) return undefined;
  const probe = el.cloneNode(false) as HTMLElement;
  probe.removeAttribute("data-big-number");
  probe.setAttribute("aria-hidden", "true");
  probe.textContent = text;
  probe.style.fontSize = "";
  probe.style.position = "absolute";
  probe.style.visibility = "hidden";
  probe.style.width = "auto";
  box.appendChild(probe);
  const base = parseFloat(window.getComputedStyle(probe).fontSize);
  const needed = probe.scrollWidth;
  box.removeChild(probe);
  const pad = window.getComputedStyle(box);
  const room =
    box.clientWidth -
    (parseFloat(pad.paddingLeft) || 0) -
    (parseFloat(pad.paddingRight) || 0);
  if (!(base > 0) || !(room > 0) || needed <= room) return undefined;
  return Math.floor((base * room) / needed);
}

/**
 * A hero figure that counts up from zero when its frame starts (600 ms, ease-out), tabular so it
 * never jitters. Under reduced motion, or once settled, it shows the value at once. It stays on
 * one line and, if the final figure is wider than its box ("15.6 مليون ر.س"), shrinks to fit.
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
  const final = format(value);
  const ref = useRef<HTMLSpanElement>(null);
  const [fitPx, setFitPx] = useState<number>();

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let live = true;
    const measure = () => {
      if (live) setFitPx(fitFontPx(el, final));
    };
    measure();
    // Web fonts change the width: measure again once they are in.
    void document.fonts?.ready.then(measure);
    return () => {
      live = false;
    };
  }, [final, className]);

  return (
    <span
      ref={ref}
      data-big-number
      // leading-none goes after the size: tailwind-merge drops a leading class that comes before a
      // text-[size] one, and the inherited 22 px line box let the figure run over its label.
      className={cn(
        "tabular font-semibold",
        className,
        "leading-none whitespace-nowrap",
      )}
      style={fitPx ? { fontSize: `${fitPx}px` } : undefined}
    >
      {progress === 1 ? final : format(shown)}
    </span>
  );
}
