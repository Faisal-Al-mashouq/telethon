"use client";

import { create } from "zustand";
import {
  APPEARANCE_KEY,
  type Appearance,
  applyAppearance,
  DEFAULT_APPEARANCE,
  parseAppearance,
} from "@/lib/appearance";

interface AppearanceStore extends Appearance {
  /** Reads this device's saved choices. The inline script has already applied them. */
  load(): void;
  update(patch: Partial<Appearance>): void;
  reset(): void;
}

function commit(next: Appearance) {
  applyAppearance(document.documentElement, next);
  try {
    window.localStorage.setItem(APPEARANCE_KEY, JSON.stringify(next));
  } catch {
    // Storage can be blocked (private windows); the choice still holds for this page.
  }
}

const choices = (s: Appearance): Appearance => ({
  theme: s.theme,
  light: s.light,
  dark: s.dark,
  glass: s.glass,
  density: s.density,
});

export const useAppearance = create<AppearanceStore>()((set, get) => ({
  ...DEFAULT_APPEARANCE,
  load() {
    let raw: string | null = null;
    try {
      raw = window.localStorage.getItem(APPEARANCE_KEY);
    } catch {
      // Fall back to the defaults.
    }
    set(parseAppearance(raw));
  },
  update(patch) {
    const next = { ...choices(get()), ...patch };
    set(next);
    commit(next);
  },
  reset() {
    set({ ...DEFAULT_APPEARANCE });
    commit(DEFAULT_APPEARANCE);
  },
}));
