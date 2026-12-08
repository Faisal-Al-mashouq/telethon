// What the stage shows of the relay, and the staged timeline that stands in when the backend
// can't answer. Text and numbers come from the engine's own Scenario 5 (Nova eSIM) and L1's rigged
// plan for it (backend/app/l1/seed.json), so a staged run reads like a live one: 7 checks, 92 %,
// Nova 0 of 23, one approval for 21 customers, Nova's agent fixing it in ~17 s.

import { AGENT_STEP_SECONDS } from "@/data/engine";
import { investigationSeconds, scenarios } from "@/data/scenarios";
import { PARTNER_PACE } from "./steps";
import type {
  AggregatorCaseStatus,
  Locale,
  Localized,
  PeerRow,
} from "@/data/types";

export interface L1CallView {
  id: string;
  /** The tool's name, e.g. "logfire.query_traces": shown as is, monospaced. */
  tool: string;
  /** Its arguments, compact: "service=soob-esim window=60". */
  args: string;
  /** What it found, one line (tool output: English, shown LTR in both languages). */
  finding: string;
  /** It found something worth citing. */
  signal: boolean;
}

export interface PartnerStepView {
  id: string;
  kind: "acknowledged" | "status" | "fix";
  body: Localized;
  at: number;
}

export interface UpdateView {
  id: string;
  kind: "ack" | "fixed";
  body: string;
  locale: Locale;
  at: number;
}

export interface RelayView {
  /** Hana's case, small on the staff side; absent when staged. */
  caseId?: string;
  calls: L1CallView[];
  verdict: { confidence: number; ownerAggregatorId: string; title: Localized };
  peers: PeerRow[];
  /** L1 has finished: the case is waiting for a person. */
  reviewable: boolean;
  /** Customers with the same fault, grouped with Hana's case. */
  customers: number;
  approval: { state: "waiting" | "approved"; by?: string; at?: number };
  partner: {
    status: AggregatorCaseStatus | "none";
    sentAt?: number;
    slaDueAt?: number;
    steps: PartnerStepView[];
    fixedInMs?: number;
  };
  /** Updates sent to Hana, oldest first. */
  updates: UpdateView[];
  /** Customers told it's fixed. */
  told: number;
}

/** Times the staged timeline runs on. */
export interface RelayMarks {
  /** Hana's case was opened (the prepare step). */
  preparedAt?: number;
  /** The 20 other customers were added. */
  spawnedAt?: number;
  /** L2 approved (or asked to, before L1 finished: it lands when L1 does). */
  approvedAt?: number;
}

const S5 = scenarios[5];
const SEC = 1000;

/** The engine's own pace and numbers for Scenario 5. */
export const STAGED_RELAY = {
  l1DoneMs: investigationSeconds(5) * SEC,
  spawned: 20,
  /** One second per grouped customer joining would drag; they join over ~2 s. */
  groupingMs: 2_000,
  ownerAggregatorId: "nova",
  slaMs: 4 * 60 * 60 * SEC,
  /** Nova Assist's three steps: pick up, confirm, post the fix (engine AGENT_STEP_SECONDS). */
  pickUpMs: AGENT_STEP_SECONDS.new * SEC,
  confirmMs: (AGENT_STEP_SECONDS.new + AGENT_STEP_SECONDS.acknowledged) * SEC,
  fixMs:
    (AGENT_STEP_SECONDS.new +
      AGENT_STEP_SECONDS.acknowledged +
      AGENT_STEP_SECONDS.fixing) *
    SEC,
  /** Hana wrote in Arabic, so every update reaches her in Arabic. */
  locale: "ar" as Locale,
} as const;

/** L1's rigged plan for the eSIM case and what each call returns (backend/app/l1, Scenario 5). */
export const STAGED_CALLS: readonly L1CallView[] = [
  {
    id: "c1",
    tool: "orders.read",
    args: "order=ORD-77812",
    finding:
      "Nova 5G Unlimited eSIM: ACTIVATION_PENDING · Soob delivered the activation code; Nova's API still reports the profile as not released, so the phone has nothing to download.",
    signal: true,
  },
  {
    id: "c2",
    tool: "logfire.query_traces",
    args: "order=ORD-77812",
    finding:
      "5 spans, 1 failing: nova.get_esim_status on nova-api (profile not released)",
    signal: true,
  },
  {
    id: "c3",
    tool: "logfire.query_logs",
    args: "service=soob-esim window=60 limit=5",
    finding:
      "1 error, 1 warn in 60 min: profile_state=CONFIRMED, expected RELEASED",
    signal: true,
  },
  {
    id: "c4",
    tool: "deploys.recent",
    args: "service=soob-esim hours=24",
    finding: "No soob-esim deploys in 24 h",
    signal: false,
  },
  {
    id: "c5",
    tool: "logfire.query_metrics",
    args: "service=soob-esim metric=install_failures window=60",
    finding:
      "eSIM install failures per minute: 0.2 → 12 /min, rising since 24 min ago",
    signal: true,
  },
  {
    id: "c6",
    tool: "operator.status",
    args: "operator=nova",
    finding:
      "Nova Mobile: degraded · Nova's status API: eSIM profile release degraded in the last 3 hours.",
    signal: true,
  },
  {
    id: "c7",
    tool: "runbooks.search",
    args: "query=esim profile not released",
    finding:
      "RB-ESIM-07 eSIM profile not released by the operator: the operator must release the profiles on its SM-DP+",
    signal: true,
  },
];

/** Nova Assist's words at each step, as the engine posts them over MCP. */
export const AGENT_STEPS: Record<PartnerStepView["kind"], Localized> = {
  acknowledged: {
    en: "Pulled the case and evidence pack. Checking it against our systems now.",
    ar: "سحبتُ الحالة وحزمة الأدلة، وأتحقق منها في أنظمتنا الآن.",
  },
  status: {
    en: "Confirmed: the fault is on our side, as the evidence shows. Working on the fix.",
    ar: "تأكدنا: الخلل من جهتنا كما تُظهر الأدلة. نعمل على الإصلاح.",
  },
  fix: S5.fixNote,
};

/** "order=ORD-77812 window=60": a call's arguments in one compact line. */
export function formatArgs(args: Record<string, string | number>): string {
  return Object.entries(args)
    .map(([k, v]) => `${k}=${v}`)
    .join(" ");
}

/** Shared by the live adapter: the verdict and comparison of the scenario a case belongs to. */
export const S5_VERDICT = {
  confidence: S5.verdict.confidence,
  ownerAggregatorId: S5.verdict.aggregatorId ?? "nova",
  title: S5.verdict.title,
};
export const S5_PEERS: PeerRow[] = S5.evidence.peers?.rows ?? [];

/**
 * The relay as the staged run has it at `now`: L1 done 12 s after Hana's case opened, 20 more
 * customers grouping with hers, one approval, Nova Assist picking it up at 5 s, confirming at 10 s
 * and fixing at 17 s, and Hana told in Arabic at the approval and at the fix.
 */
export function stagedRelay(marks: RelayMarks, now: number): RelayView {
  const R = STAGED_RELAY;
  const reviewable =
    marks.preparedAt === undefined || now >= marks.preparedAt + R.l1DoneMs;
  const joined =
    marks.spawnedAt === undefined || now < marks.spawnedAt
      ? 0
      : Math.min(
          R.spawned,
          Math.floor(((now - marks.spawnedAt) / R.groupingMs) * R.spawned) + 1,
        );
  const customers = 1 + joined;
  const approved = marks.approvedAt !== undefined && now >= marks.approvedAt;
  const base = {
    calls: [...STAGED_CALLS],
    verdict: S5_VERDICT,
    peers: S5_PEERS,
    reviewable,
    customers,
  };
  if (!approved)
    return {
      ...base,
      approval: { state: "waiting" },
      partner: { status: "none", steps: [] },
      updates: [],
      told: 0,
    };

  const sentAt = marks.approvedAt!;
  const t = now - sentAt;
  const steps: PartnerStepView[] = [];
  if (t >= R.pickUpMs)
    steps.push({
      id: "staged-ack",
      kind: "acknowledged",
      body: AGENT_STEPS.acknowledged,
      at: sentAt + R.pickUpMs,
    });
  if (t >= R.confirmMs)
    steps.push({
      id: "staged-status",
      kind: "status",
      body: AGENT_STEPS.status,
      at: sentAt + R.confirmMs,
    });
  const fixed = t >= R.fixMs;
  if (fixed)
    steps.push({
      id: "staged-fix",
      kind: "fix",
      body: AGENT_STEPS.fix,
      at: sentAt + R.fixMs,
    });
  const status: AggregatorCaseStatus = fixed
    ? "fixed"
    : t >= R.confirmMs
      ? "fixing"
      : t >= R.pickUpMs
        ? "acknowledged"
        : "new";

  const updates: UpdateView[] = [
    {
      id: "staged-update-ack",
      kind: "ack",
      body: S5.customerAck[R.locale],
      locale: R.locale,
      at: sentAt,
    },
  ];
  if (fixed)
    updates.push({
      id: "staged-update-fixed",
      kind: "fixed",
      body: S5.customerUpdate[R.locale],
      locale: R.locale,
      at: sentAt + R.fixMs,
    });

  return {
    ...base,
    approval: { state: "approved", by: "layla", at: sentAt },
    partner: {
      status,
      sentAt,
      slaDueAt: sentAt + R.slaMs,
      steps,
      fixedInMs: fixed ? R.fixMs : undefined,
    },
    updates,
    told: fixed ? customers : 0,
  };
}

/**
 * Frame 7 at the stage's own pace (PARTNER_PACE): Nova Assist's three steps and Hana's two
 * Arabic updates land within ~3 s of the frame starting, whatever the live agent is doing (it
 * takes ~17 s and finishes in the background). Words and numbers are the engine's own, so the
 * replay reads the same as the live run: the steps carry the engine's timestamps, "Fixed in 17 s",
 * all the grouped customers told. `reveal` is ms into the frame, Infinity once settled.
 */
export function pacedPartner(
  view: RelayView,
  reveal: number,
  enteredAt: number,
): RelayView {
  const R = STAGED_RELAY;
  const P = PARTNER_PACE;
  const sentAt = view.partner.sentAt ?? view.approval.at ?? enteredAt;
  const steps: PartnerStepView[] = [];
  const kinds = [
    ["acknowledged", P.ackMs, R.pickUpMs],
    ["status", P.statusMs, R.confirmMs],
    ["fix", P.fixMs, R.fixMs],
  ] as const;
  for (const [kind, paceMs, engineMs] of kinds)
    if (reveal >= paceMs)
      steps.push({
        id: `paced-${kind}`,
        kind,
        body: AGENT_STEPS[kind],
        at: sentAt + engineMs,
      });
  const fixed = reveal >= P.fixMs;
  const status: AggregatorCaseStatus = fixed
    ? "fixed"
    : reveal >= P.statusMs
      ? "fixing"
      : reveal >= P.ackMs
        ? "acknowledged"
        : "new";
  const live = (kind: UpdateView["kind"]) =>
    view.updates.find((u) => u.kind === kind);
  const updates: UpdateView[] = [
    live("ack") ?? {
      id: "paced-update-ack",
      kind: "ack",
      body: S5.customerAck[R.locale],
      locale: R.locale,
      at: sentAt,
    },
  ];
  if (fixed)
    updates.push(
      live("fixed") ?? {
        id: "paced-update-fixed",
        kind: "fixed",
        body: S5.customerUpdate[R.locale],
        locale: R.locale,
        at: sentAt + R.fixMs,
      },
    );
  return {
    ...view,
    approval:
      view.approval.state === "approved"
        ? view.approval
        : { state: "approved", by: "layla", at: sentAt },
    partner: {
      status,
      sentAt,
      slaDueAt: view.partner.slaDueAt ?? sentAt + R.slaMs,
      steps,
      fixedInMs: fixed ? R.fixMs : undefined,
    },
    updates,
    told: fixed ? view.customers : 0,
  };
}
