import type { Locale } from "@/data/types";
import {
  TIME_ZONE,
  formatDuration,
  formatNumber,
  intlLocale,
} from "@/lib/format";

const secondUnit: Record<Locale, string> = { en: "s", ar: "ث" };
const msUnit: Record<Locale, string> = { en: "ms", ar: "ملي ث" };

/**
 * Detection latency: "36 ms" under a tenth of a second (never "0.0 s"), "0.4 s" under ten
 * seconds, "12 s" under a minute, "2m" beyond.
 */
export function formatLatency(ms: number, locale: Locale): string {
  if (ms >= 60_000) return formatDuration(ms, locale);
  if (ms < 100) {
    const value = formatNumber(Math.max(1, Math.round(ms)), locale, {
      maximumFractionDigits: 0,
    });
    return `${value} ${msUnit[locale]}`;
  }
  const seconds = ms / 1000;
  const digits = seconds < 10 ? 1 : 0;
  const value = formatNumber(seconds, locale, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  return `${value} ${secondUnit[locale]}`;
}

/** Whole riyals: "SAR 8,261". */
export function formatSar(value: number, locale: Locale): string {
  return formatNumber(value, locale, {
    style: "currency",
    currency: "SAR",
    currencyDisplay: locale === "ar" ? "symbol" : "code",
    maximumFractionDigits: 0,
  }).replace(/ /g, " ");
}

/** A rate with one decimal ("18.0%"); exactly none or all reads "0%" / "100%". */
export function formatRate(fraction: number, locale: Locale): string {
  const digits = fraction === 0 || fraction === 1 ? 0 : 1;
  return formatNumber(fraction, locale, {
    style: "percent",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

const secondsClock = new Map<Locale, Intl.DateTimeFormat>();

/** "08:05:07": the ticker's time, precise to the second. */
export function formatClockSeconds(at: number, locale: Locale): string {
  let f = secondsClock.get(locale);
  if (!f) {
    f = new Intl.DateTimeFormat(intlLocale[locale], {
      timeZone: TIME_ZONE,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    secondsClock.set(locale, f);
  }
  return f.format(at);
}

/** Wrap a Latin token (model, APN profile, change id) so Arabic text around it doesn't reorder it. */
export function isolate(text: string): string {
  return `⁦${text}⁩`;
}
