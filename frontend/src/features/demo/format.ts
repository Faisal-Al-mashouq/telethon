// Small formatters the stage shares: Western digits in both languages (lib/format's intlLocale).

import { aggregators, people } from "@/data/fixtures";
import type { Locale } from "@/data/types";
import { formatLatency } from "@/features/sentinel/format";
import { formatNumber } from "@/lib/format";

/** "18.0%": a failure rate, always one decimal so 18.0 vs 2.0 reads as a pair. */
export function formatRate(fraction: number, locale: Locale): string {
  return formatNumber(fraction, locale, {
    style: "percent",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

/** "92%": a confidence, whole points. */
export function formatConfidence(fraction: number, locale: Locale): string {
  return formatNumber(fraction, locale, {
    style: "percent",
    maximumFractionDigits: 0,
  });
}

/** "14.2": events per second, one decimal. */
export function formatEps(value: number, locale: Locale): string {
  return formatNumber(value, locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

/**
 * Detection time as the stage says it: "≤ 1 s" for anything up to a second, so the live run's
 * tick-to-tick jitter (0.4 s, 0.6 s, 1.0 s) never contradicts the presenter; slower reads exact.
 */
export function stageLatency(ms: number, locale: Locale): string {
  // In Arabic "≤ 1" sits in a left-to-right isolate: bare, the RTL line mirrors ≤ into ≥.
  if (ms <= 1000) return locale === "ar" ? "⁦≤ 1⁩ ث" : "≤ 1 s";
  return formatLatency(ms, locale);
}

/** Whole seconds, rounded: "17". */
export function formatSeconds(ms: number, locale: Locale): string {
  return formatNumber(Math.round(ms / 1000), locale);
}

/** "Nova Mobile" / «نوفا موبايل»; the id itself if the fixtures don't know it. */
export function aggregatorName(id: string, locale: Locale): string {
  return aggregators[id]?.name[locale] ?? id;
}

/** "Layla Al-Qahtani" / «ليلى القحطاني»; the id itself if the fixtures don't know them. */
export function personName(id: string, locale: Locale): string {
  return people[id]?.name[locale] ?? id;
}

/** "Layla Al-Qahtani · L2 reviewer": who a person is, for the approval cards. */
export function personRole(id: string, locale: Locale): string | undefined {
  return people[id]?.role[locale];
}
