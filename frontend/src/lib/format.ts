import type { Locale } from "@/data/types";

/** Western (Latin) digits in both locales: steadier in tabular data and common in Saudi product UI. */
export const intlLocale: Record<Locale, string> = {
  en: "en-GB",
  ar: "ar-SA-u-nu-latn",
};

const units: Record<Locale, { d: string; h: string; m: string; s: string }> = {
  en: { d: "d", h: "h", m: "m", s: "s" },
  ar: { d: "ي", h: "س", m: "د", s: "ث" },
};

/** Compact duration: "2h 14m", "14m", "42s", "2d 2h". Sign is ignored; callers say "overdue". */
export function formatDuration(ms: number, locale: Locale): string {
  const u = units[locale];
  const total = Math.floor(Math.abs(ms) / 1000);
  const days = Math.floor(total / 86_400);
  const hours = Math.floor((total % 86_400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (days > 0) return `${days}${u.d} ${hours}${u.h}`;
  if (hours > 0) return `${hours}${u.h} ${minutes}${u.m}`;
  if (minutes > 0) return `${minutes}${u.m}`;
  return `${seconds}${u.s}`;
}

/** Ticking timer: "1:04:09" or "04:09". */
export function formatTimer(ms: number): string {
  const total = Math.floor(Math.abs(ms) / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Every clock and date on screen is Riyadh time, whatever zone the laptop is set to. */
export const TIME_ZONE = "Asia/Riyadh";

const clockFormats = new Map<Locale, Intl.DateTimeFormat>();

export function formatClock(at: number, locale: Locale): string {
  let f = clockFormats.get(locale);
  if (!f) {
    f = new Intl.DateTimeFormat(intlLocale[locale], {
      timeZone: TIME_ZONE,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    clockFormats.set(locale, f);
  }
  return f.format(at);
}

const justNow: Record<Locale, string> = { en: "just now", ar: "الآن" };

const relativeFormats = new Map<Locale, Intl.RelativeTimeFormat>();

export function formatRelative(
  at: number,
  now: number,
  locale: Locale,
): string {
  let f = relativeFormats.get(locale);
  if (!f) {
    f = new Intl.RelativeTimeFormat(intlLocale[locale], {
      numeric: "auto",
      style: "short",
    });
    relativeFormats.set(locale, f);
  }
  const seconds = Math.round((at - now) / 1000);
  if (Math.abs(seconds) < 45) return justNow[locale];
  const minutes = Math.round(seconds / 60);
  if (Math.abs(minutes) < 60) return f.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return f.format(hours, "hour");
  return f.format(Math.round(hours / 24), "day");
}

export function formatNumber(
  value: number,
  locale: Locale,
  options?: Intl.NumberFormatOptions,
) {
  return new Intl.NumberFormat(intlLocale[locale], options).format(value);
}

/** Whole percentage points. Anything short of 1 tops out at 99, so 0.996 never reads as certain. */
export function percentPoints(fraction: number): number {
  const points = Math.round(fraction * 100);
  return fraction < 1 ? Math.min(points, 99) : points;
}

export function formatPercent(fraction: number, locale: Locale): string {
  return formatNumber(percentPoints(fraction) / 100, locale, {
    style: "percent",
    maximumFractionDigits: 0,
  });
}

const dayTimeFormats = new Map<Locale, Intl.DateTimeFormat>();

/** "2026-12-08": the calendar day in Riyadh. */
const riyadhDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function sameDay(a: number, b: number): boolean {
  return riyadhDay.format(a) === riyadhDay.format(b);
}

/** The hour of the day (0-23) in Riyadh. */
export function riyadhHour(at: number): number {
  return Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: TIME_ZONE,
      hour: "2-digit",
      hourCycle: "h23",
    }).format(at),
  );
}

/** Clock time for today ("01:04"), with a short Gregorian date otherwise ("3 Dec, 01:04"). */
export function formatWhen(at: number, now: number, locale: Locale): string {
  if (sameDay(at, now)) return formatClock(at, locale);
  let f = dayTimeFormats.get(locale);
  if (!f) {
    f = new Intl.DateTimeFormat(intlLocale[locale], {
      timeZone: TIME_ZONE,
      calendar: "gregory",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    dayTimeFormats.set(locale, f);
  }
  return f.format(at);
}
