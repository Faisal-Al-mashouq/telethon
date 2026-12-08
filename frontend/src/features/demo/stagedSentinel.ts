// What the stage shows of Sentinel, and the staged timeline that stands in when the backend can't
// answer. The staged constants are the engine's own rehearsed values (DEMO-FLOW.md §3.6, every one
// pinned in stagedSentinel.test.ts), so a run that falls back shows the same numbers a live run
// does: 312 · 18.0 % vs 2.0 % (n = 1,733) · over the 200 cap · 309 verified + 3 to a person.

import type { Localized } from "@/data/types";
import type {
  ApprovalReason,
  RemediationState,
  SignalState,
  TickerMark,
} from "@/features/sentinel/types";
import { easeOut } from "./lanes";

export interface TickerLineView {
  id: string;
  /** The event type, e.g. "esim.download_failed": a language-neutral token. */
  type: string;
  /** Language-neutral tokens (model, firmware, pool, cell), shown LTR. */
  label: string;
  mark?: TickerMark;
}

export interface IncidentView {
  /** The live incident's id, for the approve call; absent when staged. */
  id?: string;
  ownerAggregatorId: string;
  count: number;
  cohortLabel: Localized;
  rate: number;
  baseline: number;
  n: number;
  detectionLatencyMs: number;
  linkedChange?: { summary: Localized; leadMs: number };
  triangulation: { cell: SignalState; cohort: SignalState; line: SignalState };
  cap: number;
  approvalReasons: ApprovalReason[];
  remediation: {
    state: RemediationState;
    total: number;
    verified: number;
    escalated: number;
    approvedBy?: string;
  };
  /** Masked lines of the customers handed to a person, e.g. "+966 5• ••• ••11". */
  humanQueue: string[];
  /** The "fixed" SMS as the first customer gets it, masked line, no IDs. */
  sms: Localized;
  sentByLanguage: { ar: number; en: number };
}

export interface SentinelTilesView {
  latencyMs?: number;
  affected: number;
  contacts: number;
  tickets: number;
  avoided: number;
  valueSar: number;
  costPerContactSar: number;
}

export interface SentinelView {
  subscribers: number;
  eventsPerSecond: number;
  /** Newest first. */
  ticker: TickerLineView[];
  /** The eSIM incident at Nova Mobile, once planted. */
  incident?: IncidentView;
  tiles: SentinelTilesView;
}

/** Times the staged timeline runs on: when the fault was planted and the fix approved. */
export interface SentinelMarks {
  injectedAt?: number;
  approvedAt?: number;
}

/** The engine's rehearsed values (§3.6). */
export const STAGED_SENTINEL = {
  subscribers: 12_000,
  eventsPerSecond: 14.2,
  eventsPerSecondFixing: 48.6,
  count: 312,
  n: 1_733,
  rate: 0.18,
  baseline: 0.02,
  cap: 200,
  verified: 309,
  escalated: 3,
  fixMs: 8_000,
  detectionLatencyMs: 400,
  leadMs: 5 * 60_000,
  costPerContactSar: 6.59,
  smsAr: 217,
  smsEn: 92,
  ownerAggregatorId: "nova",
  cohortLabel: {
    en: "Galaxy A56 5G · A566BXXS6CZK2 · SM-DP+ pool B",
    ar: "⁦Galaxy A56 5G · A566BXXS6CZK2 · SM-DP+ pool B⁩",
  } satisfies Localized,
  linkedChange: {
    en: "Nova Mobile changed SM-DP+ profile template NM-ESIM-T17 → T18 for pool B",
    ar: "غيّرت نوفا موبايل قالب ملفات ⁦SM-DP+⁩ من ⁦NM-ESIM-T17⁩ إلى ⁦T18⁩ للمجموعة ⁦B⁩",
  } satisfies Localized,
  humanQueue: ["+966 5• ••• ••11", "+966 5• ••• ••35", "+966 5• ••• ••78"],
  sms: {
    en: "Dear customer, the eSIM for your line ending ••31 couldn't download. We have sent it again and it is now installed. No action is needed. Nova Mobile",
    ar: "عميلنا العزيز، تعذّر تنزيل الشريحة الإلكترونية للرقم المنتهي بـ ⁦••31⁩، وقد أعدنا إرسالها وتم تثبيتها بنجاح. لا يلزمك أي إجراء. نوفا موبايل",
  } satisfies Localized,
} as const;

/** A healthy background: orders, payments, eSIMs and data sessions going through. */
const BACKGROUND: readonly Omit<TickerLineView, "id">[] = [
  { type: "session.started", label: "Galaxy S25 · RUH-03" },
  { type: "esim.code_issued", label: "iPhone 17 · iOS 27.1 · pool A" },
  { type: "payment.captured", label: "mada · PSP-1" },
  { type: "order.created", label: "mada · PSP-1" },
  { type: "esim.download_completed", label: "iPhone 16 · iOS 26.6 · pool A" },
  { type: "session.started", label: "Redmi Note 15 Pro · JED-05" },
  { type: "payment.captured", label: "Apple Pay · PSP-1" },
  { type: "esim.code_issued", label: "Galaxy A36 5G · One UI 8.5 · pool B" },
  { type: "session.started", label: "iPhone 17 · DMM-04" },
  { type: "order.created", label: "Apple Pay · PSP-1" },
  {
    type: "esim.download_completed",
    label: "Galaxy S25 · One UI 8.5 · pool A",
  },
  { type: "session.started", label: "Galaxy A36 5G · RUH-05" },
];
const FAILING = {
  type: "esim.download_failed",
  label: "Galaxy A56 5G · A566BXXS6CZK2 · pool B",
  mark: "violation",
} as const;
const FIXED = {
  type: "esim.download_completed",
  label: "Galaxy A56 5G · A566BXXS6CZK2 · pool B",
  mark: "fix",
} as const;
/** A new line every this many ms on the staged ticker. */
export const TICKER_STEP_MS = 350;
const TICKER_LENGTH = 8;

function ticker(marks: SentinelMarks, now: number): TickerLineView[] {
  const newest = Math.floor(now / TICKER_STEP_MS);
  const lines: TickerLineView[] = [];
  for (let i = 0; i < TICKER_LENGTH; i++) {
    const seq = newest - i;
    const at = seq * TICKER_STEP_MS;
    const fixing =
      marks.approvedAt !== undefined &&
      at >= marks.approvedAt &&
      at < marks.approvedAt + STAGED_SENTINEL.fixMs;
    const failing =
      marks.injectedAt !== undefined &&
      at >= marks.injectedAt &&
      (marks.approvedAt === undefined || at < marks.approvedAt);
    // Every other line is the incident's while it fails or is being fixed; the rest is background.
    const special = (fixing || failing) && seq % 2 === 0;
    const base = special
      ? fixing
        ? FIXED
        : FAILING
      : BACKGROUND[
          ((seq % BACKGROUND.length) + BACKGROUND.length) % BACKGROUND.length
        ];
    lines.push({ id: `staged-${seq}`, ...base });
  }
  return lines;
}

const zeroTiles: SentinelTilesView = {
  affected: 0,
  contacts: 0,
  tickets: 0,
  avoided: 0,
  valueSar: 0,
  costPerContactSar: STAGED_SENTINEL.costPerContactSar,
};

/**
 * Sentinel as the staged run has it at `now`: all clear until the fault is planted, the 312
 * incident awaiting approval, then the fix verifying over ~8 s to 309 verified and 3 to a person.
 * A pure function of the marks and the clock.
 */
export function stagedSentinel(
  marks: SentinelMarks,
  now: number,
): SentinelView {
  const S = STAGED_SENTINEL;
  const fixT =
    marks.approvedAt === undefined ? undefined : now - marks.approvedAt;
  const running = fixT !== undefined && fixT < S.fixMs;
  const base = {
    subscribers: S.subscribers,
    eventsPerSecond: running ? S.eventsPerSecondFixing : S.eventsPerSecond,
    ticker: ticker(marks, now),
  };
  if (marks.injectedAt === undefined || now < marks.injectedAt)
    return { ...base, tiles: zeroTiles };

  const progress = fixT === undefined ? 0 : easeOut(fixT, S.fixMs);
  const verified = Math.round(S.verified * progress);
  const escalated =
    fixT === undefined
      ? 0
      : fixT >= S.fixMs
        ? S.escalated
        : fixT >= S.fixMs * 0.75
          ? 2
          : 0;
  const state: RemediationState =
    fixT === undefined ? "awaiting_approval" : running ? "running" : "done";
  const smsAr = Math.round((S.smsAr * verified) / S.verified);

  return {
    ...base,
    incident: {
      ownerAggregatorId: S.ownerAggregatorId,
      count: S.count,
      cohortLabel: S.cohortLabel,
      rate: S.rate,
      baseline: S.baseline,
      n: S.n,
      detectionLatencyMs: S.detectionLatencyMs,
      linkedChange: { summary: S.linkedChange, leadMs: S.leadMs },
      triangulation: { cell: "normal", cohort: "high", line: "normal" },
      cap: S.cap,
      approvalReasons: ["blast_radius", "partner_system"],
      remediation: {
        state,
        total: S.count,
        verified,
        escalated,
        approvedBy: fixT === undefined ? undefined : "layla",
      },
      humanQueue: S.humanQueue.slice(0, escalated),
      sms: S.sms,
      sentByLanguage: { ar: smsAr, en: verified - smsAr },
    },
    tiles: {
      latencyMs: S.detectionLatencyMs,
      affected: S.count,
      contacts: 0,
      tickets: 0,
      avoided: verified,
      valueSar: Math.round(verified * S.costPerContactSar),
      costPerContactSar: S.costPerContactSar,
    },
  };
}

/**
 * A fix still running, landed on its end state: what a Next press during frame 3 shows when the
 * lane is live and the backend is still verifying. The end state is the engine's own (every one of
 * the 312 verified but the 3 it hands to a person, the SMS split AR 217 · EN 92), valued at the
 * run's own cost per contact, so when the stream catches up the numbers don't move.
 */
export function completeFix(view: SentinelView): SentinelView {
  const inc = view.incident;
  if (!inc || inc.remediation.state !== "running") return view;
  const S = STAGED_SENTINEL;
  const escalated = Math.max(inc.remediation.escalated, S.escalated);
  const verified = inc.count - escalated;
  const ar = Math.round((S.smsAr * verified) / S.verified);
  const queue = [...inc.humanQueue];
  for (const line of S.humanQueue)
    if (queue.length < escalated && !queue.includes(line)) queue.push(line);
  return {
    ...view,
    incident: {
      ...inc,
      remediation: { ...inc.remediation, state: "done", verified, escalated },
      humanQueue: queue,
      sentByLanguage: { ar, en: verified - ar },
    },
    tiles: {
      ...view.tiles,
      affected: inc.count,
      avoided: verified,
      valueSar: verified * view.tiles.costPerContactSar,
    },
  };
}
