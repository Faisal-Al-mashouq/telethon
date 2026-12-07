import { describe, expect, it } from "vitest";
import {
  formatClock,
  formatDuration,
  formatNumber,
  formatPercent,
  formatRelative,
  formatWhen,
  percentPoints,
} from "./format";

const MIN = 60_000;
const HOUR = 60 * MIN;

describe("formatDuration", () => {
  it("shows hours and minutes for long spans", () => {
    expect(formatDuration(2 * HOUR + 14 * MIN, "en")).toBe("2h 14m");
  });

  it("drops the hour part under an hour", () => {
    expect(formatDuration(14 * MIN + 20_000, "en")).toBe("14m");
  });

  it("shows seconds under a minute", () => {
    expect(formatDuration(42_000, "en")).toBe("42s");
  });

  it("shows days for multi-day spans", () => {
    expect(formatDuration(50 * HOUR, "en")).toBe("2d 2h");
  });

  it("uses Arabic unit letters with Western digits", () => {
    expect(formatDuration(2 * HOUR + 14 * MIN, "ar")).toBe("2س 14د");
  });

  it("treats negative spans by magnitude", () => {
    expect(formatDuration(-5 * MIN, "en")).toBe("5m");
  });
});

describe("formatClock", () => {
  it("renders 24-hour time with Western digits in both locales", () => {
    const at = new Date(2026, 11, 7, 14, 5).getTime();
    expect(formatClock(at, "en")).toBe("14:05");
    expect(formatClock(at, "ar")).toBe("14:05");
  });
});

describe("formatRelative", () => {
  it("says how long ago in English", () => {
    const now = Date.now();
    expect(formatRelative(now - 3 * MIN, now, "en")).toBe("3 min ago");
  });

  it("says just now for very recent events", () => {
    const now = Date.now();
    expect(formatRelative(now - 10_000, now, "en")).toBe("just now");
  });

  it("uses Western digits in Arabic", () => {
    const now = Date.now();
    expect(formatRelative(now - 3 * MIN, now, "ar")).toMatch(/3/);
  });
});

describe("formatNumber", () => {
  it("groups thousands with Western digits in both locales", () => {
    expect(formatNumber(128_450, "en")).toBe("128,450");
    expect(formatNumber(128_450, "ar")).toBe("128,450");
  });
});

describe("percentPoints and formatPercent", () => {
  it("rounds to whole points", () => {
    expect(percentPoints(0.86)).toBe(86);
    expect(percentPoints(0.304)).toBe(30);
    expect(formatPercent(0.86, "en")).toBe("86%");
  });

  it("never shows 100% for a value below 1", () => {
    expect(percentPoints(0.996)).toBe(99);
    expect(percentPoints(0.9999)).toBe(99);
    expect(formatPercent(0.996, "en")).toBe("99%");
    expect(formatPercent(0.996, "ar")).toBe("99٪");
  });

  it("shows 100% only for a full value", () => {
    expect(percentPoints(1)).toBe(100);
    expect(formatPercent(1, "en")).toBe("100%");
  });
});

describe("formatWhen", () => {
  const now = new Date(2026, 11, 12, 9, 30).getTime();

  it("shows only the clock time for today", () => {
    const at = new Date(2026, 11, 12, 1, 4).getTime();
    expect(formatWhen(at, now, "en")).toBe("01:04");
    expect(formatWhen(at, now, "ar")).toBe("01:04");
  });

  it("adds a short date for another day", () => {
    const at = new Date(2026, 11, 3, 1, 4).getTime();
    expect(formatWhen(at, now, "en")).toBe("3 Dec, 01:04");
  });

  it("adds a short Gregorian date in Arabic, with Western digits", () => {
    const at = new Date(2026, 11, 3, 1, 4).getTime();
    expect(formatWhen(at, now, "ar")).toBe("3 ديسمبر، 01:04");
  });

  it("treats just before midnight as another day", () => {
    const at = new Date(2026, 11, 11, 23, 50).getTime();
    const justAfter = new Date(2026, 11, 12, 0, 10).getTime();
    expect(formatWhen(at, justAfter, "en")).toBe("11 Dec, 23:50");
  });

  it("dates a deadline that falls tomorrow", () => {
    const at = new Date(2026, 11, 13, 8, 0).getTime();
    expect(formatWhen(at, now, "en")).toBe("13 Dec, 08:00");
  });
});
