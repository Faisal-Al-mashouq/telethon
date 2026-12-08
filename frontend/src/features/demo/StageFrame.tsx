"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

export const ARTBOARD = { width: 1920, height: 1080 } as const;

/** The scale that fits the artboard in a window of this size, letterboxed. */
export function fitScale(width: number, height: number): number {
  if (width <= 0 || height <= 0) return 0;
  return Math.min(width / ARTBOARD.width, height / ARTBOARD.height);
}

/**
 * The stage is always light, whatever the saved appearance or the laptop's scheme: a dark stage
 * washes out on a projector. Forces data-theme="light" on <html> while mounted and puts back
 * what was there on leave.
 */
export function useStageLight() {
  useEffect(() => {
    const root = document.documentElement;
    const before = root.getAttribute("data-theme");
    root.setAttribute("data-theme", "light");
    return () => {
      if (before === null) root.removeAttribute("data-theme");
      else root.setAttribute("data-theme", before);
    };
  }, []);
}

/**
 * A fixed 1920 × 1080 artboard scaled to fit the window and centred, so a projector at 1366 × 768
 * shows exactly what a 1920 × 1080 screen does: no reflow, no scrollbars. It stops above the
 * presenter bar when that is open. Hidden until measured, so it never flashes at the wrong size.
 */
export function StageFrame({
  children,
  label,
}: {
  children: ReactNode;
  label: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState<number | null>(null);

  useStageLight();

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setScale(fitScale(el.clientWidth, el.clientHeight));
    measure();
    window.addEventListener("resize", measure);
    const observer =
      typeof ResizeObserver === "undefined"
        ? undefined
        : new ResizeObserver(measure);
    observer?.observe(el);
    return () => {
      window.removeEventListener("resize", measure);
      observer?.disconnect();
    };
  }, []);

  return (
    <div
      ref={box}
      data-stage-frame
      className="fixed inset-x-0 top-0 bottom-[var(--presenter-h)] flex items-center justify-center overflow-hidden bg-canvas [color-scheme:light]"
    >
      <section
        aria-label={label}
        data-artboard
        style={{
          width: ARTBOARD.width,
          height: ARTBOARD.height,
          transform: `scale(${scale ?? 1})`,
          visibility: scale === null ? "hidden" : undefined,
        }}
        className="relative shrink-0 origin-center overflow-hidden bg-canvas leading-[1.25] text-fg [&:lang(ar)]:leading-[1.4]"
      >
        {children}
      </section>
    </div>
  );
}
