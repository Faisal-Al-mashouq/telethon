import { describe, expect, it } from "vitest";
import {
  DEFAULT_SIZE_INDEX,
  OPERATOR_SIZES,
  formatCompact,
  formatMultiple,
  formatSarCompact,
  type OperatorSize,
} from "./scaleModel";

/** DEMO-FLOW.md §5, base case of money model v2.2, value for value. */
const expected: Record<OperatorSize["id"], OperatorSize> = {
  platform: {
    id: "platform",
    lines: 250_000,
    humanContactsBefore: 250_000,
    humanContactsAvoided: 51_560,
    faultContactsPrevented: 20_000,
    customersFixedBeforeCalling: 68_966,
    engineerHoursFreed: 3_175,
    engineerFteFreed: 1.7,
    fewerContactsSar: 272_000,
    engineerTimeSar: 67_000,
    costsCutSar: 340_000,
    feeSar: 250_000,
    netSar: 90_000,
    roi: 1.4,
    roi3yr: 0.6,
    paybackMonth: null,
    revenueProtectedSar: 187_000,
    cfoCase: { costsCutSar: 199_000, roi: 0.8 },
  },
  mvno: {
    id: "mvno",
    lines: 2_000_000,
    humanContactsBefore: 3_000_000,
    humanContactsAvoided: 596_544,
    faultContactsPrevented: 240_000,
    customersFixedBeforeCalling: 827_586,
    engineerHoursFreed: 38_455,
    engineerFteFreed: 20,
    fewerContactsSar: 3_110_000,
    engineerTimeSar: 817_000,
    costsCutSar: 3_930_000,
    feeSar: 2_000_000,
    netSar: 1_930_000,
    roi: 2,
    roi3yr: 1.5,
    paybackMonth: 17,
    revenueProtectedSar: 2_000_000,
    cfoCase: { costsCutSar: 2_260_000, roi: 1.1 },
  },
  national: {
    id: "national",
    lines: 8_100_000,
    humanContactsBefore: 12_150_000,
    humanContactsAvoided: 2_364_682,
    faultContactsPrevented: 972_000,
    customersFixedBeforeCalling: 3_351_724,
    engineerHoursFreed: 156_565,
    engineerFteFreed: 81.5,
    fewerContactsSar: 12_240_000,
    engineerTimeSar: 3_330_000,
    costsCutSar: 15_570_000,
    feeSar: 6_480_000,
    netSar: 9_090_000,
    roi: 2.4,
    roi3yr: 1.8,
    paybackMonth: 17,
    revenueProtectedSar: 12_090_000,
    cfoCase: { costsCutSar: 8_870_000, roi: 1.4 },
  },
};

describe("scaleModel", () => {
  it("holds every base-case value of the money model, per size", () => {
    expect(OPERATOR_SIZES.map((s) => s.id)).toEqual([
      "platform",
      "mvno",
      "national",
    ]);
    for (const size of OPERATOR_SIZES) expect(size).toEqual(expected[size.id]);
  });

  it("orders the sizes by lines and opens on the national operator", () => {
    const lines = OPERATOR_SIZES.map((s) => s.lines);
    expect(lines).toEqual([...lines].sort((a, b) => a - b));
    expect(OPERATOR_SIZES[DEFAULT_SIZE_INDEX].id).toBe("national");
  });

  it.each(OPERATOR_SIZES)(
    "$id: the return is costs cut over the fee, to one decimal",
    (s) => {
      expect(Math.round((s.costsCutSar / s.feeSar) * 10) / 10).toBe(s.roi);
    },
  );

  it.each(OPERATOR_SIZES)(
    "$id: costs cut are fewer contacts plus engineer time, within rounding",
    (s) => {
      const sum = s.fewerContactsSar + s.engineerTimeSar;
      expect(Math.abs(sum - s.costsCutSar) / s.costsCutSar).toBeLessThan(0.005);
      expect(s.netSar).toBe(s.costsCutSar - s.feeSar);
      expect(s.faultContactsPrevented).toBeLessThan(s.humanContactsAvoided);
    },
  );

  it("formats counts compactly with Western digits in both languages", () => {
    expect(formatCompact(2_364_682, "en")).toBe("2.4M");
    expect(formatCompact(596_544, "en")).toBe("597k");
    expect(formatCompact(51_560, "en")).toBe("52k");
    expect(formatCompact(3_175, "en")).toBe("3.2k");
    expect(formatCompact(950, "en")).toBe("950");
    expect(formatCompact(2_000_000, "en")).toBe("2M");
    expect(formatCompact(2_364_682, "ar")).toBe("2.4 مليون");
    expect(formatCompact(596_544, "ar")).toBe("597 ألف");
  });

  it("formats money as SAR, never a currency symbol a judge might misread", () => {
    expect(formatSarCompact(15_570_000, "en")).toBe("SAR 15.6M");
    expect(formatSarCompact(340_000, "en")).toBe("SAR 340k");
    expect(formatSarCompact(15_570_000, "ar")).toBe("15.6 مليون ر.س");
    expect(formatMultiple(2.4, "en")).toBe("2.4×");
    expect(formatMultiple(2, "ar")).toBe("2.0×");
  });
});
