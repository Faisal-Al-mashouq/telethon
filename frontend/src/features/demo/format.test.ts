import { describe, expect, it } from "vitest";
import {
  aggregatorName,
  formatConfidence,
  formatEps,
  formatRate,
  formatSeconds,
  personName,
  personRole,
  stageLatency,
} from "./format";

describe("demo format", () => {
  it("writes rates with one decimal and Western digits", () => {
    expect(formatRate(0.18, "en")).toBe("18.0%");
    expect(formatRate(0.02, "en")).toBe("2.0%");
    expect(formatRate(0.18, "ar")).toMatch(/^18\.0/);
  });

  it("writes confidence in whole points", () => {
    expect(formatConfidence(0.92, "en")).toBe("92%");
    expect(formatConfidence(0.92, "ar")).toMatch(/^92/);
  });

  it("writes events per second with one decimal and seconds whole", () => {
    expect(formatEps(14.2, "en")).toBe("14.2");
    expect(formatEps(13, "ar")).toBe("13.0");
    expect(formatSeconds(17_400, "en")).toBe("17");
  });

  it("says detection up to a second as ≤ 1 s, so run-to-run jitter never shows", () => {
    for (const ms of [400, 600, 1000])
      expect(stageLatency(ms, "en")).toBe("≤ 1 s");
    // Isolated left to right, so the RTL line can't mirror ≤ into ≥.
    expect(stageLatency(400, "ar")).toBe("⁦≤ 1⁩ ث");
    expect(stageLatency(2500, "en")).toBe("2.5 s");
  });

  it("names partners and people in the page language", () => {
    expect(aggregatorName("nova", "en")).toBe("Nova Mobile");
    expect(aggregatorName("nova", "ar")).toBe("نوفا موبايل");
    expect(aggregatorName("unknown-co", "en")).toBe("unknown-co");
    expect(personName("layla", "en")).toBe("Layla Al-Qahtani");
    expect(personName("nova-agent", "en")).toBe("Nova Assist");
    expect(personName("someone", "ar")).toBe("someone");
    expect(personRole("layla", "en")).toBe("L2 reviewer");
  });
});
