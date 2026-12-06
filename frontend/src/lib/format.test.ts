import { describe, expect, it } from "vitest";
import { formatClock, formatDuration, formatRelative } from "./format";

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
