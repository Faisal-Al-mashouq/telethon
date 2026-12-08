// The CaseRelay domain model. Fixtures, the demo store and every screen share these types;
// a real backend should return the same shapes from `src/data/api.ts`.

export type Locale = "en" | "ar";
export type Localized = Record<Locale, string>;

/** Who has to fix it. "customer" means a setting or step on the customer's own side. */
export type OwnerKind = "soob" | "aggregator" | "customer" | "unknown";
export type ScenarioId = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type Channel = "chat" | "voice";

export interface Aggregator {
  id: string;
  name: Localized;
  /** Hours the aggregator has to post a fix once a case reaches them. */
  slaHours: number;
  /** Their own AI agent is connected over MCP and works cases automatically. */
  agentConnected: boolean;
  mcpEndpoint: string;
}

export interface Customer {
  id: string;
  name: Localized;
  /** E.164 without spaces, e.g. +966552147731. Staff views mask it. */
  phone: string;
  language: Locale;
  city: Localized;
}

export interface Order {
  id: string;
  customerId: string;
  aggregatorId: string;
  product: Localized;
  /** How a customer would describe it. Customers only ever see this, never `id`. */
  plainLabel: Localized;
  plainDetail: Localized;
  purchasedMinutesAgo: number;
}

export interface InvestigationStep {
  /** Seconds after the investigation starts. */
  at: number;
  label: Localized;
}

export type SpanStatus = "ok" | "error";

export interface TraceSpan {
  id: string;
  name: string;
  service: string;
  side: "soob" | "aggregator";
  startMs: number;
  durationMs: number;
  status: SpanStatus;
  depth: number;
  note?: string;
}

export interface LogLine {
  /** Milliseconds relative to the failing request. */
  offsetMs: number;
  level: "info" | "warn" | "error";
  service: string;
  message: string;
}

export interface MetricSeries {
  label: Localized;
  unit: string;
  /** Evenly spaced points; one per minute. */
  points: number[];
  /** Where the spike starts. Absent when the metric is steady, which is itself evidence. */
  spikeFrom?: number;
}

/** How many of one aggregator's orders passed a step, out of those that reached it. */
export interface PeerRow {
  aggregatorId: string;
  ok: number;
  total: number;
}

/**
 * The same step, through the same Soob flow, at every aggregator over the same window.
 * Soob sells for all of them, so the others are the control group for the one that fails.
 */
export interface PeerComparison {
  /** What is counted, e.g. "eSIM profiles released since 09:40". */
  label: Localized;
  rows: PeerRow[];
}

export interface Evidence {
  traceId: string;
  trace: TraceSpan[];
  logs: LogLine[];
  metric: MetricSeries;
  peers?: PeerComparison;
}

export interface Verdict {
  owner: OwnerKind;
  aggregatorId?: string;
  /** 0..1 */
  confidence: number;
  title: Localized;
  description: Localized;
}

export interface Scenario {
  id: ScenarioId;
  title: Localized;
  /** What a customer typically says, in their own words. */
  customerStatement: Localized;
  investigation: InvestigationStep[];
  verdict: Verdict;
  evidence: Evidence;
  /** The update every affected customer gets once the fix is posted. */
  customerUpdate: Localized;
  /** Sent with the approval: tells the customer the cause is found and who is fixing it. */
  customerAck: Localized;
  fixNote: Localized;
}

export type CaseStage =
  "investigating" | "review" | "with_owner" | "fixed" | "rejected";

export type HumanActionKind =
  | "approved"
  /** Joined an incident after a human approved it; `by` approved, `note` is the incident. */
  | "covered"
  | "edited"
  | "rejected"
  | "reassigned"
  | "revealed"
  | "fix_posted"
  /** The aggregator said the fault isn't theirs; `by` is who, `note` is their reason. */
  | "returned";

export interface HumanAction {
  kind: HumanActionKind;
  by: string;
  at: number;
  note?: string;
}

export interface Case {
  id: string;
  scenarioId: ScenarioId;
  customerId: string;
  orderId: string;
  channel: Channel;
  /** The customer's own words, in the language they wrote or spoke. */
  statement: { text: string; locale: Locale };
  openedAt: number;
  /** Internal SLA for Soob to review and route the case. */
  slaDueAt: number;
  investigationStartedAt: number;
  /** Stored stage. `investigating` turns into `review` once the L1 steps finish (see stageAt). */
  stage: CaseStage;
  verdict: Verdict;
  verdictEditedBy?: string;
  incidentId?: string;
  assignee: string;
  aggregatorCaseId?: string;
  fixedAt?: number;
  actions: HumanAction[];
}

export type TimelineKind =
  | "first_report"
  | "grouped"
  | "approved"
  | "sent"
  | "acknowledged"
  | "fixed"
  | "notified"
  | "returned";

export interface TimelineEvent {
  kind: TimelineKind;
  at: number;
  /** Who did it: a person, "L1" for the AI, or an aggregator agent name. */
  by: string;
  actor: "human" | "ai" | "system" | "agent";
  count?: number;
  /** How sure the AI was, 0..1, when the event is an AI judgment (L0 matching the order). */
  confidence?: number;
}

export interface Incident {
  id: string;
  scenarioId: ScenarioId;
  caseIds: string[];
  createdAt: number;
  timeline: TimelineEvent[];
  aggregatorCaseId?: string;
  /**
   * A reviewer ended the standing approval: later reports of the same fault still join the
   * incident, but wait for review instead of going to the owner on the earlier approval.
   */
  autoJoinStopped?: { by: string; at: number };
}

export type AggregatorCaseStatus =
  | "new"
  | "acknowledged"
  | "fixing"
  | "fixed"
  /** The aggregator said the fault isn't theirs and gave a reason. Soob's reviewer has it again. */
  | "returned";

export interface ThreadMessage {
  id: string;
  at: number;
  from: "soob" | "aggregator" | "agent" | "system";
  kind?: "sent" | "reminder" | "acknowledged" | "status" | "fix" | "returned";
  author: string;
  body: Localized;
  /** The agent's own confidence, 0..1, on a judgment it reports (confirming the fault, the fix). */
  confidence?: number;
}

export interface AggregatorCase {
  id: string;
  aggregatorId: string;
  scenarioId: ScenarioId;
  /** The approved case or incident this was sent from. */
  sourceCaseId: string;
  incidentId?: string;
  customerCount: number;
  status: AggregatorCaseStatus;
  sentAt: number;
  slaDueAt: number;
  stoppedAt?: number;
  /** Automatic reminders sent so far (at 50%, 75% and 90% of the SLA). */
  remindersSent: number;
  thread: ThreadMessage[];
}

export type McpTool =
  | "notify_new_case"
  | "list_open_cases"
  | "get_case"
  | "get_evidence"
  | "update_status"
  | "post_fix"
  | "reminder";

export interface McpActivity {
  id: string;
  at: number;
  direction: "in" | "out";
  tool: McpTool;
  aggregatorCaseId?: string;
  summary: Localized;
}

export interface CustomerNotification {
  id: string;
  caseId: string;
  customerId: string;
  locale: Locale;
  kind: "ack" | "fixed";
  body: string;
  at: number;
}

export type ChatStep = "describe" | "phone" | "code" | "order" | "escalated";

export type ChatWidget = "phone" | "code" | "orders" | "tracker";

export interface ChatMessage {
  id: string;
  at: number;
  from: "customer" | "l0";
  /** Free text the customer typed or said. */
  text?: string;
  /** A key in the `chat` messages namespace for L0's lines, so they follow the UI language. */
  textKey?: string;
  vars?: Record<string, string>;
  widget?: ChatWidget;
}

export interface ChatSession {
  step: ChatStep;
  messages: ChatMessage[];
  caseId?: string;
}
