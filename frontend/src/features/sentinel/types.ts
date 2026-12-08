// Mirrors backend/app/sentinel/models.py. JSON is camelCase; times are epoch ms.
import type { Locale, Localized } from "@/data/types";

export type DefectId = "payment" | "esim" | "silent" | "control";
export type RuleId =
  "INV-01" | "INV-02" | "INV-04" | "INV-05" | "COH-01" | "SIL-01";
export type PlaybookId =
  | "PB-01"
  | "PB-02"
  | "PB-03"
  | "PB-04"
  | "PB-05"
  | "PB-06"
  | "PB-07"
  | "PB-08"
  | "PB-09";
export type SentinelOwner = "soob" | "aggregator" | "operator" | "unknown";
export type AttributionBasis = "cell" | "cohort" | "line" | "config" | "none";
export type PreCaseStatus =
  | "open"
  | "remediating"
  | "verifying"
  | "resolved"
  | "escalated"
  | "false_positive";
export type IncidentStatus = "open" | "mitigating" | "resolved";
export type RemediationState =
  | "idle"
  | "auto_pending"
  | "awaiting_approval"
  | "running"
  | "done"
  | "blocked_kill_switch";
export type ApprovalReason = "blast_radius" | "risk_tier" | "partner_system";
export type SignalState = "high" | "normal" | "na";
export type TickerMark = "violation" | "fix" | "change" | undefined;

export interface SentinelEventLine {
  eventId: string;
  ts: number;
  type: string; // EventType
  subscriberId?: string; // hashed, 16 hex
  /** Language-neutral tokens only (model, firmware, "pool B", cell id, route id) joined by " · ",
   *  e.g. "Galaxy A56 5G · A566BXXS6CZK2 · pool B". Never words that need translating, never personal data.
   *  Rendered inside <bdi dir="ltr">. */
  label?: string;
  mark?: TickerMark;
}

export interface EvidenceItem {
  eventId?: string;
  ts: number;
  claim: Localized;
}

export interface ActionRecord {
  playbookId: PlaybookId;
  attempt: 1 | 2;
  key: string; // `${precaseId}:${playbookId}:${attempt}`
  at: number;
  by: string; // "sentinel" or a person id
  result: "ok" | "failed" | "skipped_kill_switch";
  verifiedAt?: number;
}

export interface PreCaseSummary {
  id: string;
  ruleId: RuleId;
  subscriberId: string;
  msisdnMasked: string;
  severity: 1 | 2 | 3 | 4;
  detectedAt: number;
  latencyMs: number;
  owner: SentinelOwner;
  ownerAggregatorId?: string;
  status: PreCaseStatus;
  escalationReason?: "verify_failed" | "kill_switch" | "needs_human";
  incidentId?: string;
}

export interface PreCase extends PreCaseSummary {
  language: Locale;
  aggregatorId: string;
  cohortKey: string;
  firstEventAt: number;
  breachAt: number;
  evidence: EvidenceItem[];
  basis: AttributionBasis;
  confidence: number;
  actions: ActionRecord[];
  notified?: "fixed" | "fixing";
}

export interface Signal {
  state: SignalState;
  /** Observed rate (0..1) for cohort; worst cell/neighbour-median ratio for cell. */
  value?: number;
  /** Baseline rate (cohort) or threshold ratio (cell: 2). */
  baseline?: number;
  n?: number;
  z?: number;
  /** Line: pre-cases whose failure is isolated to the line (cohort and cell normal). */
  isolated?: number;
}

export interface Triangulation {
  cell: Signal;
  cohort: Signal;
  line: Signal;
  apnReject: boolean;
  /** Which row of the decision table fired (DESIGN.md §5.1), 1..6. */
  row: 1 | 2 | 3 | 4 | 5 | 6;
}

export interface CohortRow {
  label: Localized; // e.g. "Galaxy A56 5G · A566BXXS6CZK2 · SM-DP+ pool B"
  n: number;
  affected: number;
  rate: number; // 0..1
  baseline: number; // 0..1
  isIncidentCohort: boolean;
}

export interface LinkedChange {
  changeId: string;
  kind: "deploy" | "config";
  at: number;
  owner: SentinelOwner;
  ownerAggregatorId?: string;
  summary: Localized;
  /** firstSeen - at, ms; always within 4 h (REL-01). */
  leadMs: number;
}

export interface Remediation {
  playbookIds: PlaybookId[];
  state: RemediationState; // transitions: DESIGN.md §6.1
  needsApproval: boolean;
  approvalReasons: ApprovalReason[];
  approval?: { by: string; at: number };
  total: number;
  pending: number; // not yet acted on
  verifying: number; // acted on, waiting for verify (incl. retries)
  retried: number; // pre-cases that needed attempt 2
  verified: number;
  escalated: number;
  creditSar?: number; // per customer, when PB-08 is in the plan
  startedAt?: number;
  finishedAt?: number;
}

export interface NotificationPreview {
  /** Rendered for the incident's first pre-case: masked line, no internal IDs. */
  fixed: Localized;
  fixing: Localized;
  sent: { fixed: number; fixing: number };
  /** Who got each message, per stored language; adds up to `sent`. */
  sentByLanguage: {
    fixed: Partial<Record<Locale, number>>;
    fixing: Partial<Record<Locale, number>>;
  };
  byLanguage: Record<Locale, number>; // affected customers per stored language
  lastSentAt?: number;
  /** SMS sender ID: the brand on most of the incident's lines ("NovaMobile"). */
  sender?: string;
}

export interface SentinelIncident {
  id: string;
  signature: string;
  ruleId: RuleId;
  title: Localized;
  summary: Localized;
  cohortKey: string;
  cohort: Record<string, string>;
  status: IncidentStatus; // transitions: DESIGN.md §6.1
  owner: SentinelOwner;
  ownerAggregatorId?: string;
  basis: AttributionBasis;
  confidence: number; // frozen at publish (§5.2)
  firstSeen: number;
  openedAt: number;
  detectionLatencyMs: number;
  count: number;
  blastRadius: number;
  triangulation: Triangulation;
  cohortComparison: CohortRow[];
  linkedChange?: LinkedChange;
  evidence: EvidenceItem[];
  remediation: Remediation;
  notifications: NotificationPreview;
}

/** GET /incidents/{id} only; never in the snapshot. */
export interface IncidentDetail extends SentinelIncident {
  precaseIds: string[];
}

export interface Playbook {
  id: PlaybookId;
  action: Localized;
  verify: Localized;
  risk: "low" | "medium";
  /** Whose systems the action changes. "aggregator" always needs a human approval (§6). */
  runsAt: "soob" | "aggregator";
  auto: boolean;
  enabled: boolean; // false = kill switch thrown
  runs: number; // actions executed since reset
}

/** Six fields, DESIGN.md §7. The three optional ones are ABSENT (not null) while there is no
 *  data, e.g. on the opening frame; check with `== null`. */
export interface SentinelMetrics {
  contactsDeflected: number;
  detectionP50Ms?: number; // absent until the first pre-case
  autoFixRate?: number; // 0..1; absent until an auto-fixed pre-case is resolved or escalated
  falsePositiveRate?: number; // 0..1; absent until the first pre-case
  preventedValueSar: number;
  affectedCustomers: number;
}

export interface SentinelCounters {
  eventsProcessed: number;
  precasesTotal: number;
  precasesOpen: number;
  incidentsOpen: number;
  verified: number;
  escalated: number;
  inboundContacts: number; // contact.inbound from affected customers since first affected
  ticketsOpened: number; // ticket.opened from affected customers since first affected
  notificationsSent: number;
}

export interface SentinelAssumptions {
  costPerContactSar: number; // SENTINEL_COST_PER_CONTACT_SAR, default 11
  deflectionWindowHours: number; // 24
}

export interface SentinelSnapshot {
  revision: number;
  now: number; // server clock; compute "x ago" against this, not the browser clock
  live: {
    subscribers: number; // 12000
    eventsPerSecond: number;
    fastLoopMs: number; // 500
    slowLoopMs: number; // 5000
  };
  metrics: SentinelMetrics;
  counters: SentinelCounters;
  assumptions: SentinelAssumptions;
  ticker: SentinelEventLine[]; // newest first, ≤ 30
  incidents: SentinelIncident[]; // published (count ≥ 5), newest first
  recentPrecases: PreCaseSummary[]; // newest first, ≤ 20
  humanQueue: PreCaseSummary[]; // escalated, ≤ 50
  playbooks: Playbook[];
  injected: Record<DefectId, boolean>;
}

export type SentinelNotice =
  | {
      type: "precase.opened";
      ruleId: RuleId;
      count: number;
      incidentId?: string;
      at: number;
    }
  | {
      type: "incident.opened";
      incidentId: string;
      ruleId: RuleId;
      title: Localized;
      owner: SentinelOwner;
      ownerAggregatorId?: string;
      blastRadius: number;
      at: number;
    }
  | {
      type: "action.executed";
      incidentId?: string;
      playbookId: PlaybookId;
      attempt: 1 | 2;
      count: number;
      by: string;
      at: number;
    }
  | { type: "case.verified"; incidentId?: string; count: number; at: number }
  | {
      type: "case.escalated";
      incidentId?: string;
      count: number;
      reason: "verify_failed" | "kill_switch" | "needs_human";
      at: number;
    };
