// The demo's business rules as pure functions: (data, args, now) -> new data.
// The zustand store calls these; a real backend would implement the same transitions server-side.

import {
  CURRENT_REVIEWER,
  REVIEW_SLA_MINUTES,
  aggregators,
  baselineCustomers,
  chatCustomer,
  chatOrders,
  makeCustomer,
  makeOrder,
  people,
  seedAggregatorCases,
  seedCases,
} from "./fixtures";
import { customerAck, customerFixed } from "./customerMessages";
import { investigationSeconds, scenarios } from "./scenarios";
import { aggregatorCaseClosed, caseGroup, stageAt } from "./selectors";
import type { DemoData } from "./state";
import type {
  AggregatorCase,
  Case,
  Channel,
  ChatMessage,
  ChatSession,
  Customer,
  CustomerNotification,
  Incident,
  Locale,
  Localized,
  McpActivity,
  McpTool,
  OwnerKind,
  ScenarioId,
  ThreadMessage,
} from "./types";

const SEC = 1000;
const MIN = 60 * SEC;

/** How sure L0 was that it found the right order for the first report. The real L0 reports its own. */
const L0_ORDER_MATCH = 0.93;

/** The confidence a mocked aggregator agent reports over MCP with each judgment. */
const AGENT_CONFIDENCE = { confirm: 0.96, fix: 0.94 };

/** Seconds an aggregator agent waits before each step: pull, confirm, post fix. */
export const AGENT_STEP_SECONDS = {
  new: 5,
  acknowledged: 5,
  fixing: 7,
} as const;
export const REMINDER_THRESHOLDS = [0.5, 0.75, 0.9];

const clone = <T>(value: T): T => structuredClone(value);

function nextSeq(d: DemoData) {
  d.counters.seq += 1;
  return `${d.counters.seq}`;
}

function scenarioOrderId(scenarioId: ScenarioId, n: number) {
  return `ORD-${70000 + n * 7 + scenarioId}`;
}

function aggregatorOf(c: Case) {
  return c.verdict.aggregatorId
    ? aggregators[c.verdict.aggregatorId]
    : undefined;
}

function sameText(text: string): Localized {
  return { en: text, ar: text };
}

// ---------------------------------------------------------------- initial data

export function initialChat(): ChatSession {
  return {
    step: "describe",
    messages: [{ id: "m0", at: 0, from: "l0", textKey: "l0.greeting" }],
  };
}

export function createInitialData(now: number): DemoData {
  const d: DemoData = {
    version: 1,
    demoStartedAt: now,
    customers: {},
    orders: {},
    cases: {},
    incidents: {},
    aggregatorCases: {},
    mcpLog: [],
    notifications: [],
    chat: initialChat(),
    agentAuto: true,
    counters: {
      case: 24830,
      incident: 412,
      aggregatorCase: 1037,
      customer: 0,
      seq: 0,
    },
  };

  for (const c of [...baselineCustomers, chatCustomer])
    d.customers[c.id] = clone(c);
  for (const o of chatOrders) d.orders[o.id] = clone(o);

  seedCases.forEach((s, i) => {
    const customer = d.customers[s.customerId];
    const scenario = scenarios[s.scenarioId];
    const openedAt = now - s.openedMinutesAgo * MIN;
    const orderId = scenarioOrderId(s.scenarioId, 100 + i);
    d.orders[orderId] = makeOrder(orderId, customer.id, s.scenarioId);

    const c: Case = {
      id: s.id,
      scenarioId: s.scenarioId,
      customerId: customer.id,
      orderId,
      channel: s.channel,
      statement: {
        text: (s.statement ?? scenario.customerStatement)[customer.language],
        locale: customer.language,
      },
      openedAt,
      slaDueAt: openedAt + REVIEW_SLA_MINUTES * MIN,
      investigationStartedAt: openedAt + 20 * SEC,
      stage: s.stage,
      verdict: clone(scenario.verdict),
      incidentId: s.incidentId,
      assignee: CURRENT_REVIEWER,
      aggregatorCaseId: s.aggregatorCaseId,
      actions: [],
    };
    if (s.approvedMinutesAgo !== undefined && s.approvedBy) {
      c.actions.push({
        kind: "approved",
        by: s.approvedBy,
        at: now - s.approvedMinutesAgo * MIN,
      });
    }
    d.cases[c.id] = c;

    if (s.incidentId) {
      const incident = d.incidents[s.incidentId] ?? {
        id: s.incidentId,
        scenarioId: s.scenarioId,
        caseIds: [],
        createdAt: openedAt,
        timeline: [
          {
            kind: "first_report",
            at: openedAt,
            by: "l0",
            actor: "ai",
            confidence: L0_ORDER_MATCH,
          },
        ],
      };
      incident.caseIds.push(c.id);
      d.incidents[s.incidentId] = incident;
    }
  });

  for (const incident of Object.values(d.incidents)) {
    const last = d.cases[incident.caseIds[incident.caseIds.length - 1]];
    incident.timeline.push({
      kind: "grouped",
      at:
        last.investigationStartedAt +
        investigationSeconds(incident.scenarioId) * SEC,
      by: "l1",
      actor: "ai",
      count: incident.caseIds.length,
    });
  }

  for (const s of seedAggregatorCases) {
    const sentAt = now - s.sentMinutesAgo * MIN;
    const aggregator = aggregators[s.aggregatorId];
    const source = d.cases[s.sourceCaseId];
    const approvedBy =
      source.actions.find((a) => a.kind === "approved")?.by ?? CURRENT_REVIEWER;
    const ac: AggregatorCase = {
      id: s.id,
      aggregatorId: s.aggregatorId,
      scenarioId: s.scenarioId,
      sourceCaseId: s.sourceCaseId,
      customerCount: 1,
      status: s.status,
      sentAt,
      slaDueAt: sentAt + aggregator.slaHours * 60 * MIN,
      remindersSent: 0,
      thread: [sentMessage(d, approvedBy, sentAt)],
    };
    for (const after of s.remindersAtMinutesAfterSend ?? []) {
      ac.remindersSent += 1;
      ac.thread.push(reminderMessage(d, ac, sentAt + after * MIN));
    }
    if (s.status === "fixed" && s.fixedAfterMinutes !== undefined) {
      const fixedAt = sentAt + s.fixedAfterMinutes * MIN;
      ac.stoppedAt = fixedAt;
      ac.thread.push({
        id: nextSeq(d),
        at: fixedAt,
        from: s.fixedBy?.endsWith("agent") ? "agent" : "aggregator",
        author: s.fixedBy ?? `${s.aggregatorId}-ops`,
        kind: "fix",
        confidence: s.fixedBy?.endsWith("agent")
          ? AGENT_CONFIDENCE.fix
          : undefined,
        body: scenarios[s.scenarioId].fixNote,
      });
      source.fixedAt = fixedAt;
      source.actions.push({
        kind: "fix_posted",
        by: s.fixedBy ?? `${s.aggregatorId}-ops`,
        at: fixedAt,
      });
    }
    d.aggregatorCases[ac.id] = ac;
  }

  seedNotifications(d);
  return d;
}

/**
 * The updates the seeded cases' customers already got: one on approval and one on fix, as
 * `notify` sends them live. Oldest first. Their ids are fixed, so the id counter (and every id
 * the live demo hands out) stays where it was.
 */
function seedNotifications(d: DemoData) {
  const sent: CustomerNotification[] = [];
  for (const c of Object.values(d.cases)) {
    const customer = d.customers[c.customerId];
    const add = (kind: "ack" | "fixed", at: number) => {
      const text = kind === "ack" ? customerAck(c) : customerFixed(c);
      sent.push({
        id: `n-${c.id}-${kind}`,
        caseId: c.id,
        customerId: customer.id,
        locale: customer.language,
        kind,
        body: text[customer.language],
        at,
      });
    };
    const approved = c.actions.find((a) => a.kind === "approved");
    if (approved) add("ack", approved.at);
    if (c.fixedAt !== undefined) add("fixed", c.fixedAt);
  }
  d.notifications = sent.sort((a, b) => a.at - b.at);
}

// ---------------------------------------------------------------- new cases

interface NewCaseInput {
  scenarioId: ScenarioId;
  customer: Customer;
  orderId: string;
  channel: Channel;
  statement: { text: string; locale: Locale };
  /** When L1 started on it. Spawned cases match an existing pattern, so they start already done. */
  investigationStartedAt: number;
}

function addCase(d: DemoData, input: NewCaseInput, now: number): string {
  d.counters.case += 1;
  const id = `CR-${d.counters.case}`;
  const scenario = scenarios[input.scenarioId];
  d.customers[input.customer.id] = input.customer;
  const c: Case = {
    id,
    scenarioId: input.scenarioId,
    customerId: input.customer.id,
    orderId: input.orderId,
    channel: input.channel,
    statement: input.statement,
    openedAt: now,
    slaDueAt: now + REVIEW_SLA_MINUTES * MIN,
    investigationStartedAt: input.investigationStartedAt,
    stage: "investigating",
    verdict: clone(scenario.verdict),
    assignee: CURRENT_REVIEWER,
    actions: [],
  };
  d.cases[id] = c;
  // L1 can only match a root cause once it has a verdict; still-running cases are grouped by tick().
  if (stageAt(c, now) === "review") group(d, c, now);
  return id;
}

/**
 * The same fault: the same failure state, at the same aggregator, on the same product. Anything
 * less and the report stands alone, however alike the two customers sound.
 */
function sameFault(d: DemoData, a: Case, b: Case) {
  const [x, y] = [d.orders[a.orderId], d.orders[b.orderId]];
  return (
    a.scenarioId === b.scenarioId &&
    x?.aggregatorId === y?.aggregatorId &&
    x?.product.en === y?.product.en
  );
}

/** L1 groups a new case with open cases that share its root cause. */
function group(d: DemoData, c: Case, now: number) {
  // A fault on a customer's own phone is theirs alone, however many share the pattern.
  if (c.verdict.owner === "customer") return;
  const open = Object.values(d.incidents).find(
    (i) =>
      sameFault(d, d.cases[i.caseIds[0]], c) &&
      i.caseIds.some(
        (id) => !["fixed", "rejected"].includes(d.cases[id].stage),
      ),
  );
  if (open) {
    joinIncident(d, open, c, now);
    return;
  }
  const peers = Object.values(d.cases).filter(
    (x) =>
      x.id !== c.id &&
      sameFault(d, x, c) &&
      !x.incidentId &&
      // A peer L1 is still investigating has no verdict yet; it joins when it finishes.
      stageAt(x, now) === "review",
  );
  if (peers.length === 0) return;

  d.counters.incident += 1;
  const members = [...peers, c].sort((a, b) => a.openedAt - b.openedAt);
  const incident: Incident = {
    id: `INC-${String(d.counters.incident).padStart(4, "0")}`,
    scenarioId: c.scenarioId,
    caseIds: members.map((m) => m.id),
    createdAt: now,
    timeline: [
      {
        kind: "first_report",
        at: members[0].openedAt,
        by: "l0",
        actor: "ai",
        confidence: L0_ORDER_MATCH,
      },
      {
        kind: "grouped",
        at: now,
        by: "l1",
        actor: "ai",
        count: members.length,
      },
    ],
  };
  for (const m of members) {
    m.incidentId = incident.id;
    m.verdict = clone(members[0].verdict);
    m.verdictEditedBy = members[0].verdictEditedBy;
  }
  d.incidents[incident.id] = incident;
}

function joinIncident(d: DemoData, incident: Incident, c: Case, now: number) {
  const lead = d.cases[incident.caseIds[0]];
  c.incidentId = incident.id;
  c.verdict = clone(lead.verdict);
  c.verdictEditedBy = lead.verdictEditedBy;
  // Keep the first customer to report at the front, even if L1 finished them last.
  incident.caseIds.push(c.id);
  incident.caseIds.sort((a, b) => d.cases[a].openedAt - d.cases[b].openedAt);
  const first = incident.timeline.find((e) => e.kind === "first_report");
  if (first) first.at = d.cases[incident.caseIds[0]].openedAt;
  const grouped = incident.timeline.find((e) => e.kind === "grouped");
  if (grouped) {
    grouped.count = incident.caseIds.length;
    grouped.at = now;
  }
  // Joining an incident that a human already approved: that approval covers this case, and the
  // case records whose approval it was. The incident's timeline holds the approval, because the
  // lead can be a late first reporter that was itself only covered. No approval, nothing is sent.
  // A reviewer can end that standing approval; from then on a late case waits for review.
  const approval = incident.timeline.findLast((e) => e.kind === "approved");
  if (approval && lead.stage === "with_owner" && !incident.autoJoinStopped) {
    c.stage = "with_owner";
    c.actions.push({
      kind: "covered",
      by: approval.by,
      at: now,
      note: incident.id,
    });
    c.aggregatorCaseId = lead.aggregatorCaseId;
    notify(d, c, "ack", now);
    if (lead.aggregatorCaseId)
      d.aggregatorCases[lead.aggregatorCaseId].customerCount += 1;
  }
}

function newCustomer(d: DemoData): Customer {
  const customer = makeCustomer(d.counters.customer);
  d.counters.customer += 1;
  return customer;
}

export function triggerScenario(
  data: DemoData,
  scenarioId: ScenarioId,
  now: number,
): DemoData {
  const d = clone(data);
  const customer = newCustomer(d);
  const orderId = scenarioOrderId(scenarioId, 200 + d.counters.customer);
  d.orders[orderId] = makeOrder(orderId, customer.id, scenarioId);
  addCase(
    d,
    {
      scenarioId,
      customer,
      orderId,
      channel: d.counters.customer % 2 ? "voice" : "chat",
      statement: {
        text: scenarios[scenarioId].customerStatement[customer.language],
        locale: customer.language,
      },
      investigationStartedAt: now,
    },
    now,
  );
  return d;
}

export function spawnCustomers(
  data: DemoData,
  count: number,
  scenarioId: ScenarioId,
  now: number,
): DemoData {
  const d = clone(data);
  for (let i = 0; i < count; i++) {
    const customer = newCustomer(d);
    const orderId = scenarioOrderId(scenarioId, 200 + d.counters.customer);
    d.orders[orderId] = makeOrder(orderId, customer.id, scenarioId);
    addCase(
      d,
      {
        scenarioId,
        customer,
        orderId,
        channel: i % 3 === 0 ? "voice" : "chat",
        statement: {
          text: scenarios[scenarioId].customerStatement[customer.language],
          locale: customer.language,
        },
        investigationStartedAt: now - investigationSeconds(scenarioId) * SEC,
      },
      now,
    );
  }
  return d;
}

/**
 * Which scenario a chat order leads to when the customer reports a fault with it: the eSIM is
 * Nova's eSIM fault, the top-up that never arrived is Soob's payment fault, the add-on that never
 * applied is the bundle fault.
 */
const chatOrderScenario: Record<string, ScenarioId> = {
  "ORD-77812": 5,
  "ORD-77544": 1,
  "ORD-76102": 3,
};

export function escalateFromChat(
  data: DemoData,
  input: { orderId: string; text: string; locale: Locale; channel: Channel },
  now: number,
): DemoData {
  const d = clone(data);
  if (d.chat.caseId) return d;
  const scenarioId = chatOrderScenario[input.orderId] ?? 5;
  const customer = { ...d.customers[chatCustomer.id], language: input.locale };
  const caseId = addCase(
    d,
    {
      scenarioId,
      customer,
      orderId: input.orderId,
      channel: input.channel,
      statement: { text: input.text, locale: input.locale },
      investigationStartedAt: now,
    },
    now,
  );
  d.chat.caseId = caseId;
  d.chat.step = "escalated";
  return d;
}

// ---------------------------------------------------------------- chat

export function chatAppend(
  data: DemoData,
  messages: Omit<ChatMessage, "id" | "at">[],
  now: number,
): DemoData {
  const d = clone(data);
  for (const m of messages)
    d.chat.messages.push({ ...m, id: `m${nextSeq(d)}`, at: now });
  return d;
}

export function chatSetStep(
  data: DemoData,
  step: ChatSession["step"],
): DemoData {
  const d = clone(data);
  d.chat.step = step;
  return d;
}

export function chatReset(data: DemoData): DemoData {
  const d = clone(data);
  d.chat = initialChat();
  return d;
}

// ---------------------------------------------------------------- L2 actions

function reviewable(d: DemoData, caseId: string, now: number) {
  const c = d.cases[caseId];
  if (!c) return [];
  return caseGroup(d, c).filter((x) => stageAt(x, now) === "review");
}

function notify(d: DemoData, c: Case, kind: "ack" | "fixed", now: number) {
  const customer = d.customers[c.customerId];
  const text = kind === "ack" ? customerAck(c) : customerFixed(c);
  d.notifications.push({
    id: `n${nextSeq(d)}`,
    caseId: c.id,
    customerId: customer.id,
    locale: customer.language,
    kind,
    body: text[customer.language],
    at: now,
  });
}

function sentMessage(d: DemoData, by: string, at: number): ThreadMessage {
  const name = people[by]?.name ?? sameText(by);
  return {
    id: nextSeq(d),
    at,
    from: "soob",
    author: by,
    kind: "sent",
    body: {
      en: `Approved by ${name.en} at Soob and sent with the evidence pack.`,
      ar: `اعتمد الحالة في صوب: ${name.ar}، وأُرسلت مع حزمة الأدلة.`,
    },
  };
}

function reminderMessage(
  d: DemoData,
  ac: AggregatorCase,
  at: number,
): ThreadMessage {
  const pct = Math.round(((at - ac.sentAt) / (ac.slaDueAt - ac.sentAt)) * 100);
  return {
    id: nextSeq(d),
    at,
    from: "system",
    author: "caserelay",
    kind: "reminder",
    body: {
      en: `Automatic reminder: ${pct}% of the response time has passed.`,
      ar: `تذكير تلقائي: مضى ${pct}% من وقت الاستجابة.`,
    },
  };
}

function logMcp(
  d: DemoData,
  tool: McpTool,
  direction: McpActivity["direction"],
  ac: AggregatorCase,
  summary: Localized,
  at: number,
) {
  d.mcpLog.push({
    id: `mcp${nextSeq(d)}`,
    at,
    direction,
    tool,
    aggregatorCaseId: ac.id,
    summary,
  });
}

export function approve(
  data: DemoData,
  caseId: string,
  by: string,
  now: number,
): DemoData {
  const group = reviewable(data, caseId, now);
  if (group.length === 0) return data;
  const lead = group[0];
  if (lead.verdict.owner === "unknown") return data;
  if (lead.verdict.owner === "aggregator" && !aggregatorOf(lead)) return data;

  const d = clone(data);
  const cases = group.map((c) => d.cases[c.id]);
  const incident = lead.incidentId ? d.incidents[lead.incidentId] : undefined;

  for (const c of cases) {
    c.stage = "with_owner";
    c.actions.push({ kind: "approved", by, at: now });
    notify(d, c, "ack", now);
  }
  incident?.timeline.push({ kind: "approved", at: now, by, actor: "human" });

  // Reports held back after the standing approval ended join the case the owner already has.
  const sent = incident?.aggregatorCaseId
    ? d.aggregatorCases[incident.aggregatorCaseId]
    : undefined;
  if (
    sent &&
    !aggregatorCaseClosed(sent) &&
    sent.aggregatorId === lead.verdict.aggregatorId
  ) {
    sent.customerCount += cases.length;
    for (const c of cases) c.aggregatorCaseId = sent.id;
    return d;
  }

  if (lead.verdict.owner === "aggregator") {
    const aggregator = aggregatorOf(lead)!;
    d.counters.aggregatorCase += 1;
    const ac: AggregatorCase = {
      id: `AC-${d.counters.aggregatorCase}`,
      aggregatorId: aggregator.id,
      scenarioId: lead.scenarioId,
      sourceCaseId: lead.id,
      incidentId: incident?.id,
      customerCount: cases.length,
      status: "new",
      sentAt: now,
      slaDueAt: now + aggregator.slaHours * 60 * MIN,
      remindersSent: 0,
      thread: [sentMessage(d, by, now)],
    };
    d.aggregatorCases[ac.id] = ac;
    for (const c of cases) c.aggregatorCaseId = ac.id;
    if (incident) incident.aggregatorCaseId = ac.id;
    incident?.timeline.push({
      kind: "sent",
      at: now,
      by: aggregator.id,
      actor: "system",
    });
    if (aggregator.agentConnected) {
      logMcp(
        d,
        "notify_new_case",
        "out",
        ac,
        {
          en: `New case ${ac.id} available to the agent`,
          ar: `الحالة ${ac.id} متاحة للوكيل`,
        },
        now,
      );
    }
  } else {
    // Soob's own team, or the customer, whose ack already carries the steps.
    incident?.timeline.push({
      kind: "sent",
      at: now,
      by: "platform",
      actor: "system",
    });
  }
  return d;
}

export function editVerdict(
  data: DemoData,
  caseId: string,
  patch: { owner?: OwnerKind; aggregatorId?: string; description?: string },
  by: string,
  now: number,
): DemoData {
  const group = reviewable(data, caseId, now);
  if (group.length === 0) return data;
  const d = clone(data);
  for (const { id } of group) {
    const c = d.cases[id];
    if (patch.owner) c.verdict.owner = patch.owner;
    if (patch.owner && patch.owner !== "aggregator")
      delete c.verdict.aggregatorId;
    if (patch.aggregatorId) c.verdict.aggregatorId = patch.aggregatorId;
    if (patch.description !== undefined)
      c.verdict.description = sameText(patch.description);
    c.verdictEditedBy = by;
    c.actions.push({ kind: "edited", by, at: now });
  }
  return d;
}

export function reject(
  data: DemoData,
  caseId: string,
  reason: string,
  by: string,
  now: number,
): DemoData {
  const group = reviewable(data, caseId, now);
  if (group.length === 0) return data;
  const d = clone(data);
  for (const { id } of group) {
    d.cases[id].stage = "rejected";
    d.cases[id].actions.push({ kind: "rejected", by, at: now, note: reason });
  }
  return d;
}

export function reassign(
  data: DemoData,
  caseId: string,
  assignee: string,
  by: string,
  now: number,
): DemoData {
  if (!data.cases[caseId]) return data;
  const d = clone(data);
  for (const c of caseGroup(d, d.cases[caseId])) {
    c.assignee = assignee;
    c.actions.push({ kind: "reassigned", by, at: now, note: assignee });
  }
  return d;
}

export function reveal(
  data: DemoData,
  caseId: string,
  by: string,
  now: number,
): DemoData {
  if (!data.cases[caseId]) return data;
  const d = clone(data);
  d.cases[caseId].actions.push({ kind: "revealed", by, at: now });
  return d;
}

// ---------------------------------------------------------------- fixes

function closeCases(
  d: DemoData,
  caseIds: string[],
  by: string,
  actor: "human" | "agent",
  now: number,
  confidence?: number,
) {
  const closed: Case[] = [];
  for (const id of caseIds) {
    const c = d.cases[id];
    if (c.stage !== "with_owner") continue;
    c.stage = "fixed";
    c.fixedAt = now;
    c.actions.push({ kind: "fix_posted", by, at: now });
    notify(d, c, "fixed", now);
    closed.push(c);
  }
  const incident = closed[0]?.incidentId
    ? d.incidents[closed[0].incidentId]
    : undefined;
  if (incident) {
    incident.timeline.push({ kind: "fixed", at: now, by, actor, confidence });
    incident.timeline.push({
      kind: "notified",
      at: now,
      by: "caserelay",
      actor: "system",
      count: closed.length,
    });
  }
}

export function postFix(
  data: DemoData,
  aggregatorCaseId: string,
  fix: { by: string; note: string | Localized; confidence?: number },
  now: number,
): DemoData {
  const current = data.aggregatorCases[aggregatorCaseId];
  if (!current || aggregatorCaseClosed(current)) return data;
  const d = clone(data);
  const ac = d.aggregatorCases[aggregatorCaseId];
  const isAgent = people[fix.by]?.kind === "agent";
  ac.status = "fixed";
  ac.stoppedAt = now;
  ac.thread.push({
    id: nextSeq(d),
    at: now,
    from: isAgent ? "agent" : "aggregator",
    author: fix.by,
    kind: "fix",
    confidence: isAgent ? fix.confidence : undefined,
    body: typeof fix.note === "string" ? sameText(fix.note) : fix.note,
  });
  if (isAgent) {
    logMcp(
      d,
      "post_fix",
      "in",
      ac,
      { en: `Fix posted on ${ac.id}`, ar: `نُشر الإصلاح على ${ac.id}` },
      now,
    );
  }
  const ids = ac.incidentId
    ? d.incidents[ac.incidentId].caseIds
    : [ac.sourceCaseId];
  closeCases(
    d,
    ids,
    fix.by,
    isAgent ? "agent" : "human",
    now,
    isAgent ? fix.confidence : undefined,
  );
  return d;
}

/**
 * Ends an incident's standing approval. Reports already covered stay with the owner; later ones
 * join the incident and wait for a reviewer.
 */
export function stopAutoJoin(
  data: DemoData,
  incidentId: string,
  by: string,
  now: number,
): DemoData {
  const incident = data.incidents[incidentId];
  if (!incident || incident.autoJoinStopped) return data;
  if (!incident.timeline.some((e) => e.kind === "approved")) return data;
  const d = clone(data);
  d.incidents[incidentId].autoJoinStopped = { by, at: now };
  return d;
}

/**
 * The aggregator says the fault isn't theirs and gives a reason. Every case on it goes back to
 * Soob's reviewer, who can send it again or change the owner. The aggregator's clock stops, and
 * the customers hear nothing new: they were told the cause was found, and that may still be true.
 */
export function returnCase(
  data: DemoData,
  aggregatorCaseId: string,
  ret: { by: string; reason: string },
  now: number,
): DemoData {
  const current = data.aggregatorCases[aggregatorCaseId];
  const reason = ret.reason.trim();
  if (!current || !reason || aggregatorCaseClosed(current)) return data;
  const d = clone(data);
  const ac = d.aggregatorCases[aggregatorCaseId];
  ac.status = "returned";
  ac.stoppedAt = now;
  ac.thread.push({
    id: nextSeq(d),
    at: now,
    from: "aggregator",
    author: ret.by,
    kind: "returned",
    body: sameText(reason),
  });
  const incident = ac.incidentId ? d.incidents[ac.incidentId] : undefined;
  for (const id of incident?.caseIds ?? [ac.sourceCaseId]) {
    const c = d.cases[id];
    if (c.aggregatorCaseId !== ac.id || c.stage !== "with_owner") continue;
    c.stage = "review";
    delete c.aggregatorCaseId;
    c.slaDueAt = now + REVIEW_SLA_MINUTES * MIN;
    c.actions.push({ kind: "returned", by: ret.by, at: now, note: reason });
  }
  if (incident) {
    delete incident.aggregatorCaseId;
    incident.timeline.push({
      kind: "returned",
      at: now,
      by: ret.by,
      actor: "human",
    });
  }
  return d;
}

/**
 * Closes a case Soob's side can vouch for: a Soob engineer after their fix ships, or the
 * reviewer once a customer confirms their own fix worked.
 */
export function markFixed(
  data: DemoData,
  caseId: string,
  by: string,
  now: number,
): DemoData {
  const c = data.cases[caseId];
  if (!c || c.stage !== "with_owner") return data;
  if (c.verdict.owner !== "soob" && c.verdict.owner !== "customer") return data;
  const d = clone(data);
  closeCases(
    d,
    caseGroup(d, d.cases[caseId]).map((x) => x.id),
    by,
    "human",
    now,
  );
  return d;
}

// ---------------------------------------------------------------- time passing

function lastActivity(ac: AggregatorCase) {
  return ac.thread.reduce(
    (t, m) => (m.kind === "reminder" ? t : Math.max(t, m.at)),
    ac.sentAt,
  );
}

function agentId(ac: AggregatorCase) {
  return `${ac.aggregatorId}-agent`;
}

function agentWorks(d: DemoData, ac: AggregatorCase) {
  return (
    d.agentAuto &&
    !aggregatorCaseClosed(ac) &&
    aggregators[ac.aggregatorId]?.agentConnected === true &&
    people[agentId(ac)] !== undefined
  );
}

function agentDue(d: DemoData, ac: AggregatorCase, now: number) {
  if (ac.status === "fixed" || ac.status === "returned") return false;
  if (!agentWorks(d, ac)) return false;
  return now >= lastActivity(ac) + AGENT_STEP_SECONDS[ac.status] * SEC;
}

function remindersDue(ac: AggregatorCase, now: number) {
  if (aggregatorCaseClosed(ac)) return 0;
  const elapsed = (now - ac.sentAt) / (ac.slaDueAt - ac.sentAt);
  return REMINDER_THRESHOLDS.filter((t) => elapsed >= t).length;
}

/** The aggregator's agent takes one step on a case: pull it, confirm the fault, post the fix. */
function agentStep(d: DemoData, ac: AggregatorCase, now: number): DemoData {
  const by = agentId(ac);
  if (ac.status === "new") {
    logMcp(
      d,
      "list_open_cases",
      "in",
      ac,
      { en: "Listed open cases (1 new)", ar: "عرض الحالات المفتوحة (1 جديدة)" },
      now,
    );
    logMcp(
      d,
      "get_case",
      "in",
      ac,
      { en: `Read case ${ac.id}`, ar: `قراءة الحالة ${ac.id}` },
      now,
    );
    logMcp(
      d,
      "get_evidence",
      "in",
      ac,
      { en: "Pulled the evidence pack", ar: "سحب حزمة الأدلة" },
      now,
    );
    ac.status = "acknowledged";
    ac.thread.push({
      id: nextSeq(d),
      at: now,
      from: "agent",
      author: by,
      kind: "acknowledged",
      body: {
        en: "Pulled the case and evidence pack. Checking it against our systems now.",
        ar: "سحبتُ الحالة وحزمة الأدلة، وأتحقق منها في أنظمتنا الآن.",
      },
    });
    if (ac.incidentId) {
      d.incidents[ac.incidentId].timeline.push({
        kind: "acknowledged",
        at: now,
        by,
        actor: "agent",
      });
    }
    return d;
  }
  if (ac.status === "acknowledged") {
    logMcp(
      d,
      "update_status",
      "in",
      ac,
      { en: "Status set to fixing", ar: "تحديث الحالة إلى قيد الإصلاح" },
      now,
    );
    ac.status = "fixing";
    ac.thread.push({
      id: nextSeq(d),
      at: now,
      from: "agent",
      author: by,
      kind: "status",
      confidence: AGENT_CONFIDENCE.confirm,
      body: {
        en: "Confirmed: the fault is on our side, as the evidence shows. Working on the fix.",
        ar: "تأكدنا: الخلل من جهتنا كما تُظهر الأدلة. نعمل على الإصلاح.",
      },
    });
    return d;
  }
  return postFix(
    d,
    ac.id,
    {
      by,
      note: scenarios[ac.scenarioId].fixNote,
      confidence: AGENT_CONFIDENCE.fix,
    },
    now,
  );
}

/** Cases whose L1 investigation finished since the last tick. */
function newlyInvestigated(d: DemoData, now: number) {
  return Object.values(d.cases).filter(
    (c) => c.stage === "investigating" && stageAt(c, now) === "review",
  );
}

/**
 * Advance time. L1 finishes investigations and groups matching cases, reminders go out at
 * 50/75/90% of an aggregator's SLA, and connected MCP agents work their cases one step at a time.
 * Returns the same object when nothing changed, so the store doesn't re-render every second.
 */
export function tick(data: DemoData, now: number): DemoData {
  const finished = newlyInvestigated(data, now);
  const work = Object.values(data.aggregatorCases).filter(
    (ac) => remindersDue(ac, now) > ac.remindersSent || agentDue(data, ac, now),
  );
  if (finished.length === 0 && work.length === 0) return data;

  let d = clone(data);
  for (const { id } of finished) {
    const c = d.cases[id];
    c.stage = "review";
    if (!c.incidentId) group(d, c, now);
  }

  for (const { id } of work) {
    const ac = d.aggregatorCases[id];
    const due = remindersDue(ac, now);
    if (due > ac.remindersSent) {
      ac.remindersSent = due;
      ac.thread.push(reminderMessage(d, ac, now));
      if (aggregators[ac.aggregatorId]?.agentConnected) {
        logMcp(
          d,
          "reminder",
          "out",
          ac,
          {
            en: `Reminder sent for ${ac.id}`,
            ar: `أُرسل تذكير للحالة ${ac.id}`,
          },
          now,
        );
      }
    }
    if (agentDue(d, ac, now)) d = agentStep(d, ac, now);
  }
  return d;
}
