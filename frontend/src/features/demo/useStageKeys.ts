"use client";

import { useEffect, useRef, useState } from "react";
import { isTypingTarget, shortcutKey } from "@/lib/keys";
import {
  ARM_WINDOW_MS,
  pressArmed,
  type Armed,
  type ArmKey,
} from "./stageMachine";

export interface StageKeyHandlers {
  /** The artboard is blanked: the next key only brings it back. */
  blank: boolean;
  /** A A approves only on the L2 frame. */
  approveEnabled: boolean;
  /** Keys 1–3 pick an operator size only on the scale frame. */
  sizesEnabled: boolean;
  /** Auto-play is running: any key but P stops it (onTakeBack), then does its job. */
  autoPlay?: boolean;
  onNext(): void;
  onBack(): void;
  onJump(step: number): void;
  onSize(index: number): void;
  onBlank(on: boolean): void;
  onFullscreen(): void;
  onReset(): void;
  onApprove(): void;
  /** P: start or stop auto-play. */
  onAutoPlay(): void;
  /** Any other key while auto-play runs: the presenter has control again. */
  onTakeBack(): void;
}

const NEXT_KEYS = new Set(["ArrowRight", "PageDown", " ", "Enter"]);
const BACK_KEYS = new Set(["ArrowLeft", "PageUp"]);
/** Pressing a key that is only a modifier never counts as "any key". */
const MODIFIERS = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock"]);

function activatesTarget(e: KeyboardEvent) {
  const el = e.target;
  return (
    (e.key === "Enter" || e.key === " ") &&
    el instanceof HTMLElement &&
    (el.tagName === "BUTTON" || el.tagName === "A")
  );
}

/**
 * The stage's clicker-friendly keys (DEMO-FLOW.md §2.2). Returns the key armed by a first press of
 * R or A, so the stage can say "press again". P starts or stops auto-play; while it runs, any
 * other key hands control back to the presenter and then does what it always does. Typing in a field, held-down repeats and shortcuts
 * with Ctrl, Alt or Meta are left alone, and so is Shift+D (the presenter bar's).
 */
export function useStageKeys(handlers: StageKeyHandlers): ArmKey | null {
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });
  const armedRef = useRef<Armed | null>(null);
  const [armed, setArmed] = useState<ArmKey | null>(null);

  useEffect(() => {
    let disarm: ReturnType<typeof setTimeout> | undefined;
    const setArm = (next: Armed | null) => {
      armedRef.current = next;
      setArmed(next?.key ?? null);
      clearTimeout(disarm);
      if (next)
        disarm = setTimeout(() => setArm(null), ARM_WINDOW_MS[next.key]);
    };
    const arm = (key: ArmKey, fire: () => void) => {
      const result = pressArmed(armedRef.current, key, Date.now());
      setArm(result.armed);
      if (result.fire) fire();
    };

    const onKey = (e: KeyboardEvent) => {
      const h = latest.current;
      if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
      if (isTypingTarget(e.target) || MODIFIERS.has(e.key)) return;
      const letter = shortcutKey(e);
      if (e.shiftKey && letter === "d") return;
      if (letter === "p" && !e.shiftKey) {
        e.preventDefault();
        h.onAutoPlay();
        return;
      }
      if (h.autoPlay) h.onTakeBack();

      if (h.blank) {
        e.preventDefault();
        h.onBlank(false);
        return;
      }
      if (e.shiftKey && /^Digit[0-8]$/.test(e.code)) {
        e.preventDefault();
        h.onJump(Number(e.code.slice(5)));
        return;
      }
      if (e.shiftKey) return;
      if (activatesTarget(e)) return;

      if (NEXT_KEYS.has(e.key)) {
        e.preventDefault();
        h.onNext();
      } else if (BACK_KEYS.has(e.key)) {
        e.preventDefault();
        h.onBack();
      } else if (letter === "r") {
        arm("r", () => h.onReset());
      } else if (letter === "a") {
        if (h.approveEnabled) arm("a", () => h.onApprove());
      } else if (/^Digit[1-3]$/.test(e.code) && h.sizesEnabled) {
        h.onSize(Number(e.code.slice(5)) - 1);
      } else if (e.key === "." || letter === "b") {
        e.preventDefault();
        h.onBlank(true);
      } else if (letter === "f") {
        h.onFullscreen();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      clearTimeout(disarm);
    };
  }, []);

  return armed;
}
