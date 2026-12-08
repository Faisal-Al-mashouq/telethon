// The stage's only money: CaseRelay's money model v2.2 (roi_model_v2.py, source audit rev 7),
// base case, run 2026-12-08. Copied value for value from docs/demo/DEMO-FLOW.md §5, each next to
// the model row it comes from; scaleModel.test.ts pins them. If the model is re-run and changes,
// change the table in DEMO-FLOW.md §5 and this module together. Nothing here is computed on stage.

import type { Locale } from "@/data/types";
import { formatNumber } from "@/lib/format";

export type OperatorSizeId = "platform" | "mvno" | "national";

export interface OperatorSize {
  id: OperatorSizeId;
  /** §2 "lines" (Zain KSA [F:R01] for the national row). */
  lines: number;
  /** "human contacts per year, before" */
  humanContactsBefore: number;
  /** "= human contacts avoided" */
  humanContactsAvoided: number;
  /** "(a) fault contacts Sentinel removes" */
  faultContactsPrevented: number;
  /** "customers fixed/told before calling" */
  customersFixedBeforeCalling: number;
  /** "(d) engineer hours freed (capacity)" */
  engineerHoursFreed: number;
  /** "= FTE freed (capacity)" */
  engineerFteFreed: number;
  /** "= FEWER CONTACTS" (a+b+c), SAR a year */
  fewerContactsSar: number;
  /** "(d) engineer time, 25% of hours as cash", SAR a year */
  engineerTimeSar: number;
  /** "= COSTS CUT (a+b+c+d)", SAR a year */
  costsCutSar: number;
  /** "buyer pays: total", SAR a year */
  feeSar: number;
  /** "NET TO BUYER", SAR a year */
  netSar: number;
  /** "ROI steady state (costs cut / fees)" */
  roi: number;
  /** "3-YEAR ROI incl. setup and ramp" */
  roi3yr: number;
  /** "payback from contract signature, month"; null: beyond the model's 60-month horizon. */
  paybackMonth: number | null;
  /** "(f) REVENUE PROTECTED": churn, kept out of the return. */
  revenueProtectedSar: number;
  /** §3 "CFO case", the public pessimistic case. */
  cfoCase: { costsCutSar: number; roi: number };
}

/** Smallest first. The 250k and 2M rows are buyer profiles, not named operators. */
export const OPERATOR_SIZES: readonly OperatorSize[] = [
  {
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
  {
    id: "mvno",
    lines: 2_000_000,
    humanContactsBefore: 3_000_000,
    humanContactsAvoided: 596_544,
    faultContactsPrevented: 240_000,
    customersFixedBeforeCalling: 827_586,
    engineerHoursFreed: 38_455,
    engineerFteFreed: 20.0,
    fewerContactsSar: 3_110_000,
    engineerTimeSar: 817_000,
    costsCutSar: 3_930_000,
    feeSar: 2_000_000,
    netSar: 1_930_000,
    roi: 2.0,
    roi3yr: 1.5,
    paybackMonth: 17,
    revenueProtectedSar: 2_000_000,
    cfoCase: { costsCutSar: 2_260_000, roi: 1.1 },
  },
  {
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
];

/** The size a bare view of the money opens on: the national operator (Zain-KSA size). */
export const DEFAULT_SIZE_INDEX = OPERATOR_SIZES.length - 1;

const words: Record<Locale, { million: string; thousand: string }> = {
  en: { million: "M", thousand: "k" },
  ar: { million: " مليون", thousand: " ألف" },
};

/** 2,364,682 → "2.4M"; 596,544 → "597k"; 950 → "950". Arabic: «2.4 مليون», «597 ألف». */
export function formatCompact(value: number, locale: Locale): string {
  const w = words[locale];
  const one = (n: number) =>
    formatNumber(n, locale, { maximumFractionDigits: 1 });
  if (value >= 999_500) return `${one(value / 1_000_000)}${w.million}`;
  if (value >= 10_000)
    return `${formatNumber(Math.round(value / 1000), locale)}${w.thousand}`;
  if (value >= 1_000) return `${one(value / 1000)}${w.thousand}`;
  return formatNumber(value, locale);
}

/** "SAR 15.6M" / «15.6 مليون ر.س». */
export function formatSarCompact(value: number, locale: Locale): string {
  const amount = formatCompact(value, locale);
  return locale === "ar" ? `${amount} ر.س` : `SAR ${amount}`;
}

/** "2.4×", one decimal always: a return reads as a multiple. */
export function formatMultiple(value: number, locale: Locale): string {
  return `${formatNumber(value, locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}×`;
}
