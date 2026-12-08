import { describe, expect, it } from "vitest";
import {
  formatClockSeconds,
  formatLatency,
  formatRate,
  formatSar,
  isolate,
} from "./format";

describe("formatLatency", () => {
  it("shows sub-second latency in tenths of a second", () => {
    expect(formatLatency(380, "en")).toBe("0.4 s");
    expect(formatLatency(620, "ar")).toBe("0.6 ث");
  });

  it("shows milliseconds under a tenth of a second, never 0.0 s", () => {
    expect(formatLatency(36, "en")).toBe("36 ms");
    expect(formatLatency(36, "ar")).toBe("36 ملي ث");
    expect(formatLatency(99, "en")).toBe("99 ms");
    expect(formatLatency(0, "en")).toBe("1 ms");
    expect(formatLatency(100, "en")).toBe("0.1 s");
  });

  it("keeps one decimal under ten seconds and drops it above", () => {
    expect(formatLatency(1250, "en")).toBe("1.3 s");
    expect(formatLatency(12_400, "en")).toBe("12 s");
  });

  it("switches to minutes for long waits", () => {
    expect(formatLatency(150_000, "en")).toBe("2m");
  });
});

describe("formatSar", () => {
  it("formats whole riyals with grouping", () => {
    expect(formatSar(18775, "en")).toBe("SAR 18,775");
    const ar = formatSar(18775, "ar");
    expect(ar).toContain("18,775");
    expect(ar).toMatch(/ر\.س/);
  });
});

describe("formatRate", () => {
  it("shows one decimal for partial rates", () => {
    expect(formatRate(0.18, "en")).toBe("18.0%");
    expect(formatRate(0.001, "en")).toBe("0.1%");
    expect(formatRate(0.958, "en")).toBe("95.8%");
  });

  it("shows none and all without decimals", () => {
    expect(formatRate(0, "en")).toBe("0%");
    expect(formatRate(1, "en")).toBe("100%");
  });

  it("uses Western digits in Arabic", () => {
    expect(formatRate(0.02, "ar")).toMatch(/2\.0/);
  });
});

describe("formatClockSeconds", () => {
  it("shows hours, minutes and seconds on a 24 h clock", () => {
    const at = Date.UTC(2026, 11, 9, 5, 5, 7); // 08:05:07 in Riyadh, wherever the test runs
    expect(formatClockSeconds(at, "en")).toBe("08:05:07");
  });
});

describe("isolate", () => {
  it("wraps a Latin run in left-to-right isolates for Arabic text", () => {
    expect(isolate("apn-v14")).toBe("⁦apn-v14⁩");
  });
});
