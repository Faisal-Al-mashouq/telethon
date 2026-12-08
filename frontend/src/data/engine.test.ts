import { describe, expect, it } from "vitest";
import {
  approve,
  createInitialData,
  editVerdict,
  escalateFromChat,
  markFixed,
  postFix,
  reassign,
  reject,
  returnCase,
  reveal,
  spawnCustomers,
  stopAutoJoin,
  tick,
  triggerScenario,
} from "./engine";
import { reviewQueue, stageAt } from "./selectors";
import { scenarios } from "./scenarios";

const T0 = new Date(2026, 11, 7, 11, 0).getTime();
const SEC = 1000;
const MIN = 60 * SEC;

function storyAtReview() {
  let d = createInitialData(T0);
  d = escalateFromChat(
    d,
    {
      orderId: "ORD-77812",
      text: "my esim won't activate",
      locale: "en",
      channel: "chat",
    },
    T0,
  );
  const chatCaseId = d.chat.caseId!;
  d = spawnCustomers(d, 20, 5, T0 + 5 * SEC);
  const now = T0 + 30 * SEC; // L1 finishes Scenario 5 after 12 s
  // The app ticks every second; by `now` L1 has finished the chat case and grouped it.
  d = tick(d, now);
  return { d, chatCaseId, now };
}

describe("createInitialData", () => {
  it("seeds a review queue sorted by SLA risk with one grouped incident", () => {
    const d = createInitialData(T0);
    const queue = reviewQueue(d, T0);
    expect(queue.map((e) => e.scenarioId)).toEqual([6, 1, 4, 2, 7, 3]);
    const incident = queue.find((e) => e.kind === "incident");
    expect(incident?.customerCount).toBe(3);
    expect(incident?.incidentId).toBe("INC-0409");
  });

  it("gives each seeded case in one scenario its customer's own words", () => {
    // INC-0409's three Rawabi SIM cases must not read like one complaint pasted three times.
    const d = createInitialData(T0);
    const texts = Object.values(d.cases)
      .filter((c) => c.incidentId === "INC-0409")
      .map((c) => c.statement.text);
    expect(texts).toHaveLength(3);
    expect(new Set(texts).size).toBe(3);
    expect(d.cases["CR-24818"].statement.text).toBe(
      scenarios[4].customerStatement[d.customers["c03"].language],
    );
  });

  it("starts with one open and two closed aggregator cases", () => {
    const d = createInitialData(T0);
    const statuses = Object.values(d.aggregatorCases)
      .map((a) => a.status)
      .sort();
    expect(statuses).toEqual(["fixed", "fixed", "new"]);
  });

  it("seeds the updates the seeded approvals and fixes already sent their customers", () => {
    const d = createInitialData(T0);
    const sent = d.notifications.map((n) => [n.caseId, n.kind, n.at]);
    const at = (caseId: string, kind: string) =>
      kind === "ack"
        ? d.cases[caseId].actions.find((a) => a.kind === "approved")!.at
        : d.cases[caseId].fixedAt!;
    // Oldest first, as the live engine appends them.
    expect(sent).toEqual([
      ["CR-24701", "ack", at("CR-24701", "ack")],
      ["CR-24701", "fixed", at("CR-24701", "fixed")],
      ["CR-24772", "ack", at("CR-24772", "ack")],
      ["CR-24772", "fixed", at("CR-24772", "fixed")],
      ["CR-24790", "ack", at("CR-24790", "ack")],
    ]);
    for (const n of d.notifications) {
      const c = d.cases[n.caseId];
      expect(n.customerId).toBe(c.customerId);
      expect(n.locale).toBe(d.customers[c.customerId].language);
      expect(n.body.length).toBeGreaterThan(0);
    }
    // Seeding them leaves the id counter alone, so the live ids don't move.
    expect(d.counters.seq).toBe(createInitialData(T0).counters.seq);
    expect(new Set(d.notifications.map((n) => n.id)).size).toBe(5);
  });
});

describe("L1 investigation", () => {
  it("keeps a new case in investigating until the L1 steps finish", () => {
    const d = triggerScenario(createInitialData(T0), 2, T0);
    const c = Object.values(d.cases).find((x) => x.openedAt === T0)!;
    expect(stageAt(c, T0 + 5 * SEC)).toBe("investigating");
    expect(stageAt(c, T0 + 13 * SEC)).toBe("review");
  });

  it("puts a triggered case in the queue while it is still investigating", () => {
    const d = triggerScenario(createInitialData(T0), 2, T0);
    const queue = reviewQueue(d, T0 + SEC);
    expect(queue.some((e) => e.stage === "investigating")).toBe(true);
  });
});

describe("chat escalation and grouping", () => {
  it("creates a case for the chat customer with their own words", () => {
    const d = escalateFromChat(
      createInitialData(T0),
      {
        orderId: "ORD-77812",
        text: "eSIM fails",
        locale: "en",
        channel: "chat",
      },
      T0,
    );
    const c = d.cases[d.chat.caseId!];
    expect(c.scenarioId).toBe(5);
    expect(c.customerId).toBe("c-chat");
    expect(c.statement).toEqual({ text: "eSIM fails", locale: "en" });
    expect(d.chat.step).toBe("escalated");
  });

  it("groups the chat case and 20 spawned customers into one incident led by the first report", () => {
    const { d, chatCaseId } = storyAtReview();
    const incident = Object.values(d.incidents).find(
      (i) => i.scenarioId === 5,
    )!;
    expect(incident.caseIds).toHaveLength(21);
    expect(incident.caseIds[0]).toBe(chatCaseId);
    expect(incident.timeline.map((e) => e.kind)).toEqual([
      "first_report",
      "grouped",
    ]);
    expect(incident.timeline[1].count).toBe(21);
  });

  it("shows the whole incident as one queue entry", () => {
    const { d, now } = storyAtReview();
    const entries = reviewQueue(d, now).filter((e) => e.scenarioId === 5);
    expect(entries).toHaveLength(1);
    expect(entries[0].customerCount).toBe(21);
  });
});

describe("approve", () => {
  it("does nothing while L1 is still investigating", () => {
    const d = triggerScenario(createInitialData(T0), 5, T0);
    const chatCaseId = Object.values(d.cases).find(
      (x) => x.openedAt === T0,
    )!.id;
    const before = d.cases[chatCaseId].stage;
    const after = approve(d, chatCaseId, "layla", T0 + 2 * SEC);
    expect(after.cases[chatCaseId].stage).toBe(before);
    expect(Object.keys(after.aggregatorCases)).toHaveLength(3);
  });

  it("refuses a verdict whose owner is unknown", () => {
    const d = createInitialData(T0);
    const after = approve(d, "CR-24829", "layla", T0);
    expect(after.cases["CR-24829"].stage).toBe("review");
  });

  it("approves the whole incident in one action and sends one case to the aggregator", () => {
    const { d, chatCaseId, now } = storyAtReview();
    const after = approve(d, chatCaseId, "layla", now);
    const incident = Object.values(after.incidents).find(
      (i) => i.scenarioId === 5,
    )!;
    expect(
      incident.caseIds.every((id) => after.cases[id].stage === "with_owner"),
    ).toBe(true);

    const sent = Object.values(after.aggregatorCases).filter(
      (a) => a.incidentId === incident.id,
    );
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      aggregatorId: "nova",
      status: "new",
      customerCount: 21,
    });
    expect(sent[0].slaDueAt - sent[0].sentAt).toBe(4 * 60 * MIN);
  });

  it("records the approval before anything is sent", () => {
    const { d, chatCaseId, now } = storyAtReview();
    const after = approve(d, chatCaseId, "layla", now);
    const incident = Object.values(after.incidents).find(
      (i) => i.scenarioId === 5,
    )!;
    const kinds = incident.timeline.map((e) => e.kind);
    expect(kinds.indexOf("approved")).toBeLessThan(kinds.indexOf("sent"));
    expect(incident.timeline.find((e) => e.kind === "approved")).toMatchObject({
      by: "layla",
      actor: "human",
      at: now,
    });
    expect(after.cases[chatCaseId].actions.at(-1)).toMatchObject({
      kind: "approved",
      by: "layla",
      at: now,
    });
  });

  it("tells every affected customer, each in their own language", () => {
    const { d, chatCaseId, now } = storyAtReview();
    const after = approve(d, chatCaseId, "layla", now);
    const acks = after.notifications
      .slice(d.notifications.length)
      .filter((n) => n.kind === "ack");
    expect(acks).toHaveLength(21);
    for (const n of acks) {
      expect(n.locale).toBe(after.customers[n.customerId].language);
    }
  });
});

describe("edit, reject, reassign, reveal", () => {
  it("edits the owner and description and records who edited", () => {
    const d = createInitialData(T0);
    const after = editVerdict(
      d,
      "CR-24829",
      {
        owner: "aggregator",
        aggregatorId: "nova",
        description: "Nova lost the event.",
      },
      "layla",
      T0,
    );
    const c = after.cases["CR-24829"];
    expect(c.verdict.owner).toBe("aggregator");
    expect(c.verdict.description.en).toBe("Nova lost the event.");
    expect(c.verdictEditedBy).toBe("layla");
    expect(c.actions.at(-1)).toMatchObject({ kind: "edited", by: "layla" });
  });

  it("tells the customer the owner the human approved, not the AI's", () => {
    let d = createInitialData(T0);
    d = editVerdict(d, "CR-24814", { owner: "soob" }, "layla", T0);
    d = approve(d, "CR-24814", "layla", T0);
    const ack = d.notifications.find(
      (n) => n.caseId === "CR-24814" && n.kind === "ack",
    )!;
    expect(ack.body).not.toMatch(/Sahab|سحاب/);
  });

  it("can approve after a human picks the owner", () => {
    let d = createInitialData(T0);
    d = editVerdict(
      d,
      "CR-24829",
      { owner: "aggregator", aggregatorId: "nova" },
      "layla",
      T0,
    );
    d = approve(d, "CR-24829", "layla", T0);
    expect(d.cases["CR-24829"].stage).toBe("with_owner");
  });

  it("applies an edit to every case in the incident", () => {
    const d = createInitialData(T0);
    const after = editVerdict(d, "CR-24818", { owner: "soob" }, "layla", T0);
    for (const id of ["CR-24818", "CR-24820", "CR-24823"]) {
      expect(after.cases[id].verdict.owner).toBe("soob");
    }
  });

  it("rejects with a reason and takes the case out of the queue", () => {
    const d = createInitialData(T0);
    const after = reject(
      d,
      "CR-24826",
      "Logs point at Nafath, not us.",
      "layla",
      T0,
    );
    expect(after.cases["CR-24826"].stage).toBe("rejected");
    expect(after.cases["CR-24826"].actions.at(-1)).toMatchObject({
      kind: "rejected",
      note: "Logs point at Nafath, not us.",
    });
    expect(
      reviewQueue(after, T0).some((e) => e.leadCaseId === "CR-24826"),
    ).toBe(false);
  });

  it("reassigns and records who did it", () => {
    const after = reassign(
      createInitialData(T0),
      "CR-24811",
      "payments",
      "layla",
      T0,
    );
    expect(after.cases["CR-24811"].assignee).toBe("payments");
    expect(after.cases["CR-24811"].actions.at(-1)).toMatchObject({
      kind: "reassigned",
      by: "layla",
    });
  });

  it("logs who revealed a customer's personal data", () => {
    const after = reveal(createInitialData(T0), "CR-24811", "layla", T0);
    expect(after.cases["CR-24811"].actions.at(-1)).toMatchObject({
      kind: "revealed",
      by: "layla",
      at: T0,
    });
  });
});

describe("aggregator bridge", () => {
  function approvedStory() {
    const { d, chatCaseId, now } = storyAtReview();
    const after = approve(d, chatCaseId, "layla", now);
    const ac = Object.values(after.aggregatorCases).find(
      (a) => a.status === "new" && a.aggregatorId === "nova",
    )!;
    return { d: after, chatCaseId, now, acId: ac.id };
  }

  it("records which human approval covers a case that joins after approval", () => {
    const { d: approved, now } = approvedStory();
    const incidentId = Object.values(approved.incidents).find(
      (i) => i.scenarioId === 5 && i.aggregatorCaseId,
    )!.id;
    const before = new Set(Object.keys(approved.cases));
    const d = spawnCustomers(approved, 1, 5, now + SEC);
    const late = Object.values(d.cases).find((c) => !before.has(c.id))!;
    expect(late.incidentId).toBe(incidentId);
    expect(late.stage).toBe("with_owner");
    expect(late.actions).toEqual([
      expect.objectContaining({
        kind: "covered",
        by: "layla",
        note: incidentId,
      }),
    ]);
  });

  it("keeps naming the approver when the first reporter joins late and leads the incident", () => {
    const seeded = createInitialData(T0);
    let d = triggerScenario(seeded, 5, T0);
    const reporter = Object.values(d.cases).find((c) => !seeded.cases[c.id])!;
    d = spawnCustomers(d, 20, 5, T0 + SEC);
    const incident = Object.values(d.incidents).find(
      (i) => i.scenarioId === 5,
    )!;
    expect(incident.caseIds).not.toContain(reporter.id);
    d = approve(d, incident.caseIds[0], "layla", T0 + 2 * SEC);
    d = tick(d, T0 + 30 * SEC);
    expect(d.incidents[incident.id].caseIds[0]).toBe(reporter.id);
    const before = new Set(Object.keys(d.cases));
    d = spawnCustomers(d, 1, 5, T0 + 31 * SEC);
    const late = Object.values(d.cases).find((c) => !before.has(c.id))!;
    expect(late.stage).toBe("with_owner");
    expect(late.actions).toEqual([
      expect.objectContaining({ kind: "covered", by: "layla" }),
    ]);
  });

  it("carries who edited the verdict to cases that join afterwards", () => {
    const { d: start, chatCaseId, now } = storyAtReview();
    let d = editVerdict(
      start,
      chatCaseId,
      { description: "Nova SM-DP+ queue stuck" },
      "majed",
      now,
    );
    const before = new Set(Object.keys(d.cases));
    d = spawnCustomers(d, 1, 5, now + SEC);
    const late = Object.values(d.cases).find((c) => !before.has(c.id))!;
    expect(late.incidentId).toBe(d.cases[chatCaseId].incidentId);
    expect(late.verdictEditedBy).toBe("majed");
  });

  it("records L0's order-match confidence on every incident's first report", () => {
    const seeded = createInitialData(T0);
    const { d } = approvedStory();
    for (const inc of [
      ...Object.values(seeded.incidents),
      ...Object.values(d.incidents),
    ]) {
      const first = inc.timeline.find((e) => e.kind === "first_report");
      expect(first?.confidence).toBeGreaterThan(0);
    }
  });

  it("lets Nova's agent pull, confirm and fix the case on its own", () => {
    const { d: start, now, acId } = approvedStory();
    let d = tick(start, now + 6 * SEC);
    expect(d.aggregatorCases[acId].status).toBe("acknowledged");
    d = tick(d, now + 12 * SEC);
    expect(d.aggregatorCases[acId].status).toBe("fixing");
    d = tick(d, now + 20 * SEC);
    expect(d.aggregatorCases[acId].status).toBe("fixed");
    expect(d.aggregatorCases[acId].stoppedAt).toBe(now + 20 * SEC);
    // The agent's judgments (confirming the fault, posting the fix) carry its confidence.
    const said = d.aggregatorCases[acId].thread.filter(
      (m) => m.from === "agent",
    );
    expect(said.find((m) => m.kind === "acknowledged")?.confidence).toBe(
      undefined,
    );
    expect(said.find((m) => m.kind === "status")?.confidence).toBeGreaterThan(
      0,
    );
    expect(said.find((m) => m.kind === "fix")?.confidence).toBeGreaterThan(0);
    expect(d.mcpLog.map((m) => m.tool)).toEqual(
      expect.arrayContaining([
        "notify_new_case",
        "get_case",
        "get_evidence",
        "update_status",
        "post_fix",
      ]),
    );
  });

  it("does not run the agent when auto mode is off", () => {
    const { d: start, now, acId } = approvedStory();
    const d = tick({ ...start, agentAuto: false }, now + 60 * SEC);
    expect(d.aggregatorCases[acId].status).toBe("new");
  });

  it("closes every case and notifies every customer in their language when the fix is posted", () => {
    const { d: start, chatCaseId, now, acId } = approvedStory();
    const d = postFix(
      start,
      acId,
      { by: "nova-ops", note: "Profiles released." },
      now + MIN,
    );
    const incident = Object.values(d.incidents).find((i) =>
      i.caseIds.includes(chatCaseId),
    )!;
    expect(incident.caseIds.every((id) => d.cases[id].stage === "fixed")).toBe(
      true,
    );
    const fixed = d.notifications
      .slice(start.notifications.length)
      .filter((n) => n.kind === "fixed");
    expect(fixed).toHaveLength(21);
    expect(
      fixed.every((n) => n.locale === d.customers[n.customerId].language),
    ).toBe(true);
    expect(incident.timeline.map((e) => e.kind).slice(-2)).toEqual([
      "fixed",
      "notified",
    ]);
  });

  it("carries the agent's confidence in its fix onto the incident timeline", () => {
    const { d: start, chatCaseId, now, acId } = approvedStory();
    const d = postFix(
      start,
      acId,
      { by: "nova-agent", note: "Profiles released.", confidence: 0.94 },
      now + MIN,
    );
    const incident = Object.values(d.incidents).find((i) =>
      i.caseIds.includes(chatCaseId),
    )!;
    const fixed = incident.timeline.find((e) => e.kind === "fixed")!;
    expect(fixed).toMatchObject({ actor: "agent", confidence: 0.94 });
  });

  it("sends automatic reminders at half the SLA, once", () => {
    const { d: start, now, acId } = approvedStory();
    const half = now + 2 * 60 * MIN + SEC;
    let d = tick({ ...start, agentAuto: false }, half);
    expect(d.aggregatorCases[acId].remindersSent).toBe(1);
    d = tick(d, half + 10 * SEC);
    expect(d.aggregatorCases[acId].remindersSent).toBe(1);
    expect(d.mcpLog.filter((m) => m.tool === "reminder")).toHaveLength(1);
  });

  it("lets a Soob engineer mark a Soob-owned case fixed after approval", () => {
    let d = approve(createInitialData(T0), "CR-24811", "layla", T0);
    d = markFixed(d, "CR-24811", "payments", T0 + MIN);
    expect(d.cases["CR-24811"].stage).toBe("fixed");
    expect(
      d.notifications.filter((n) => n.caseId === "CR-24811").map((n) => n.kind),
    ).toEqual(["ack", "fixed"]);
  });
});

describe("standing approval", () => {
  /** The story's incident, approved and with Nova. */
  function approvedIncident() {
    const { d: review, chatCaseId, now } = storyAtReview();
    const d = approve(
      { ...review, agentAuto: false },
      chatCaseId,
      "layla",
      now,
    );
    const incidentId = d.cases[chatCaseId].incidentId!;
    const acId = d.cases[chatCaseId].aggregatorCaseId!;
    return { d, chatCaseId, incidentId, acId, now };
  }

  it("covers a later report of the same fault without a second review", () => {
    const { d, incidentId, acId, now } = approvedIncident();
    const after = spawnCustomers(d, 1, 5, now + MIN);
    const late = after.cases[after.incidents[incidentId].caseIds.at(-1)!];
    expect(late.stage).toBe("with_owner");
    expect(late.actions.at(-1)).toMatchObject({ kind: "covered", by: "layla" });
    expect(after.aggregatorCases[acId].customerCount).toBe(22);
  });

  it("leaves a report alone when the aggregator or the product differs", () => {
    // Two Nova eSIM reports are grouped and approved. Then Hana reports her Sahab top-up: it is
    // a different fault on a different aggregator's order and must not ride on the Nova approval.
    let d = triggerScenario(createInitialData(T0), 5, T0);
    d = triggerScenario(d, 5, T0 + SEC);
    d = tick(d, T0 + 30 * SEC);
    const lead = Object.values(d.cases).find((c) => c.openedAt === T0)!;
    d = approve(d, lead.id, "layla", T0 + 31 * SEC);
    const incident = d.incidents[d.cases[lead.id].incidentId!];
    d = escalateFromChat(
      d,
      {
        orderId: "ORD-77544",
        text: "my top-up didn't arrive",
        locale: "en",
        channel: "chat",
      },
      T0 + 40 * SEC,
    );
    d = tick(d, T0 + 60 * SEC);
    const other = d.cases[d.chat.caseId!];
    expect(stageAt(other, T0 + 60 * SEC)).toBe("review");
    expect(other.incidentId).toBeUndefined();
    expect(other.actions).toEqual([]);
    expect(d.incidents[incident.id].caseIds).toHaveLength(2);
  });

  it("stops covering later reports once the reviewer stops it, and holds them for review", () => {
    const { d, incidentId, acId, now } = approvedIncident();
    const stopped = stopAutoJoin(d, incidentId, "layla", now + MIN);
    expect(stopped.incidents[incidentId].autoJoinStopped).toEqual({
      by: "layla",
      at: now + MIN,
    });
    const after = spawnCustomers(stopped, 1, 5, now + 2 * MIN);
    const incident = after.incidents[incidentId];
    expect(incident.caseIds).toHaveLength(22);
    const held = after.cases[incident.caseIds.at(-1)!];
    expect(stageAt(held, now + 2 * MIN)).toBe("review");
    expect(held.actions).toEqual([]);
    expect(after.aggregatorCases[acId].customerCount).toBe(21);
    expect(after.notifications).toHaveLength(stopped.notifications.length);
  });

  it("adds a held report to the case the owner already has when the reviewer approves it", () => {
    const { d, incidentId, acId, now } = approvedIncident();
    let after = stopAutoJoin(d, incidentId, "layla", now + MIN);
    after = spawnCustomers(after, 1, 5, now + 2 * MIN);
    const heldId = after.incidents[incidentId].caseIds.at(-1)!;
    const approved = approve(after, heldId, "majed", now + 3 * MIN);
    expect(approved.cases[heldId]).toMatchObject({
      stage: "with_owner",
      aggregatorCaseId: acId,
    });
    expect(approved.cases[heldId].actions.at(-1)).toMatchObject({
      kind: "approved",
      by: "majed",
    });
    expect(approved.aggregatorCases[acId].customerCount).toBe(22);
    expect(Object.keys(approved.aggregatorCases)).toEqual(
      Object.keys(after.aggregatorCases),
    );
    expect(approved.notifications).toHaveLength(after.notifications.length + 1);
  });

  it("can't be stopped before approval, twice, or on an unknown incident", () => {
    const { d: review, chatCaseId } = storyAtReview();
    const pending = review.cases[chatCaseId].incidentId!;
    expect(stopAutoJoin(review, pending, "layla", T0)).toBe(review);
    const { d, incidentId, now } = approvedIncident();
    const stopped = stopAutoJoin(d, incidentId, "layla", now);
    expect(stopAutoJoin(stopped, incidentId, "majed", now + MIN)).toBe(stopped);
    expect(stopAutoJoin(d, "INC-0000", "layla", now)).toBe(d);
  });
});

describe("returnCase", () => {
  const REASON =
    "Profiles for these orders were released at 09:35 on our side.";

  /** The story's incident, approved and with Nova, whose agent is switched off. */
  function withNova() {
    const { d: review, chatCaseId, now } = storyAtReview();
    const d = approve(
      { ...review, agentAuto: false },
      chatCaseId,
      "layla",
      now,
    );
    const acId = d.cases[chatCaseId].aggregatorCaseId!;
    return { d, chatCaseId, acId, now };
  }

  it("sends every case on it back to Soob's review with the aggregator's reason", () => {
    const { d, chatCaseId, acId, now } = withNova();
    const at = now + 10 * MIN;
    const after = returnCase(d, acId, { by: "nova-ops", reason: REASON }, at);

    const ac = after.aggregatorCases[acId];
    expect(ac.status).toBe("returned");
    expect(ac.stoppedAt).toBe(at);
    expect(ac.thread.at(-1)).toMatchObject({
      kind: "returned",
      from: "aggregator",
      author: "nova-ops",
      body: { en: REASON },
    });

    const incident = after.incidents[after.cases[chatCaseId].incidentId!];
    expect(incident.aggregatorCaseId).toBeUndefined();
    expect(incident.timeline.at(-1)).toMatchObject({
      kind: "returned",
      by: "nova-ops",
      actor: "human",
      at,
    });
    expect(incident.caseIds).toHaveLength(21);
    for (const id of incident.caseIds) {
      const c = after.cases[id];
      expect(stageAt(c, at)).toBe("review");
      expect(c.aggregatorCaseId).toBeUndefined();
      expect(c.slaDueAt).toBe(at + 180 * MIN);
      expect(c.actions.at(-1)).toEqual({
        kind: "returned",
        by: "nova-ops",
        at,
        note: REASON,
      });
    }
    // The customers were told the cause was found; a return tells them nothing new.
    expect(after.notifications).toEqual(d.notifications);
  });

  it("needs a reason", () => {
    const { d, acId, now } = withNova();
    expect(returnCase(d, acId, { by: "nova-ops", reason: "  " }, now)).toBe(d);
  });

  it("changes nothing on a case that is fixed, already returned or unknown", () => {
    const { d, acId, now } = withNova();
    const returned = returnCase(
      d,
      acId,
      { by: "nova-ops", reason: REASON },
      now,
    );
    expect(
      returnCase(returned, acId, { by: "nova-ops", reason: REASON }, now),
    ).toBe(returned);
    const fixed = postFix(d, acId, { by: "nova-ops", note: "done" }, now);
    expect(
      returnCase(fixed, acId, { by: "nova-ops", reason: REASON }, now),
    ).toBe(fixed);
    expect(returnCase(d, "AC-0", { by: "nova-ops", reason: REASON }, now)).toBe(
      d,
    );
  });

  it("stops reminders, the agent and a late fix on a returned case", () => {
    const { d, acId, now } = withNova();
    const returned = returnCase(
      { ...d, agentAuto: true },
      acId,
      { by: "nova-ops", reason: REASON },
      now,
    );
    const later = tick(returned, now + 5 * 60 * MIN);
    expect(later.aggregatorCases[acId]).toEqual(returned.aggregatorCases[acId]);
    expect(postFix(returned, acId, { by: "nova-ops", note: "done" }, now)).toBe(
      returned,
    );
  });

  it("holds later reports of the same fault for review", () => {
    const { d, chatCaseId, acId, now } = withNova();
    const at = now + 10 * MIN;
    let after = returnCase(d, acId, { by: "nova-ops", reason: REASON }, at);
    after = spawnCustomers(after, 1, 5, at + MIN);
    const incident = after.incidents[after.cases[chatCaseId].incidentId!];
    expect(incident.caseIds).toHaveLength(22);
    const late = after.cases[incident.caseIds.at(-1)!];
    expect(stageAt(late, at + MIN)).toBe("review");
    expect(late.actions).toEqual([]);
  });

  it("goes to the owner again as a new case when the reviewer approves it a second time", () => {
    const { d, chatCaseId, acId, now } = withNova();
    const at = now + 10 * MIN;
    const returned = returnCase(
      d,
      acId,
      { by: "nova-ops", reason: REASON },
      at,
    );
    const again = approve(returned, chatCaseId, "layla", at + MIN);
    const second = again.cases[chatCaseId].aggregatorCaseId!;
    expect(second).not.toBe(acId);
    expect(again.aggregatorCases[second]).toMatchObject({
      status: "new",
      customerCount: 21,
      sentAt: at + MIN,
    });
    expect(again.aggregatorCases[acId].status).toBe("returned");
  });
});

describe("customer-side faults", () => {
  const CUSTOMER_CASE = "CR-24827";

  it("seeds a case L1 traced to the customer's own phone", () => {
    const c = createInitialData(T0).cases[CUSTOMER_CASE];
    expect(c.scenarioId).toBe(7);
    expect(c.verdict.owner).toBe("customer");
    expect(c.verdict.aggregatorId).toBeUndefined();
  });

  it("sends the customer the steps to fix it, and nothing to a partner", () => {
    const start = createInitialData(T0);
    const d = approve(start, CUSTOMER_CASE, "layla", T0);
    expect(d.cases[CUSTOMER_CASE].stage).toBe("with_owner");
    expect(d.cases[CUSTOMER_CASE].actions.at(-1)).toMatchObject({
      kind: "approved",
      by: "layla",
    });
    expect(Object.keys(d.aggregatorCases)).toEqual(
      Object.keys(start.aggregatorCases),
    );
    const ack = d.notifications.find(
      (n) => n.caseId === CUSTOMER_CASE && n.kind === "ack",
    )!;
    expect(ack.body).toMatch(/Mobile Data|بيانات الجوال/);
  });

  it("closes once the reviewer confirms the customer's fix worked", () => {
    let d = approve(createInitialData(T0), CUSTOMER_CASE, "layla", T0);
    d = markFixed(d, CUSTOMER_CASE, "layla", T0 + MIN);
    expect(d.cases[CUSTOMER_CASE].stage).toBe("fixed");
    expect(
      d.notifications
        .filter((n) => n.caseId === CUSTOMER_CASE)
        .map((n) => n.kind),
    ).toEqual(["ack", "fixed"]);
  });

  it("lets a human route a case to the customer, dropping the partner", () => {
    let d = createInitialData(T0);
    d = editVerdict(d, "CR-24814", { owner: "customer" }, "layla", T0);
    expect(d.cases["CR-24814"].verdict.owner).toBe("customer");
    expect(d.cases["CR-24814"].verdict.aggregatorId).toBeUndefined();
    d = approve(d, "CR-24814", "layla", T0);
    expect(d.cases["CR-24814"].stage).toBe("with_owner");
    expect(d.cases["CR-24814"].aggregatorCaseId).toBeUndefined();
  });

  it("doesn't group customer-side faults into an incident", () => {
    let d = createInitialData(T0);
    d = spawnCustomers(d, 3, 7, T0);
    expect(
      Object.values(d.cases).filter((c) => c.scenarioId === 7 && c.incidentId),
    ).toEqual([]);
  });
});

describe("tick", () => {
  it("groups a triggered case with its open match only once L1 has finished investigating it", () => {
    let d = triggerScenario(createInitialData(T0), 2, T0);
    const id = Object.values(d.cases).find((x) => x.openedAt === T0)!.id;
    expect(d.cases[id].incidentId).toBeUndefined();
    d = tick(d, T0 + 13 * SEC);
    const incident = d.incidents[d.cases[id].incidentId!];
    expect(incident.caseIds).toEqual(["CR-24826", id]);
    expect(
      reviewQueue(d, T0 + 13 * SEC).filter((e) => e.scenarioId === 2),
    ).toHaveLength(1);
  });

  it("keeps a still-investigating case out of an incident that spawned customers form", () => {
    let d = triggerScenario(createInitialData(T0), 5, T0);
    const first = Object.values(d.cases).find((x) => x.openedAt === T0)!.id;
    d = spawnCustomers(d, 20, 5, T0 + 2 * SEC);
    expect(d.cases[first].incidentId).toBeUndefined();
    const incident = Object.values(d.incidents).find(
      (i) => i.scenarioId === 5,
    )!;
    expect(incident.caseIds).toHaveLength(20);

    d = tick(d, T0 + 20 * SEC);
    const joined = d.incidents[incident.id];
    expect(d.cases[first].incidentId).toBe(incident.id);
    // The first customer to report still leads the incident once L1 catches up.
    expect(joined.caseIds[0]).toBe(first);
    expect(joined.timeline[0]).toMatchObject({ kind: "first_report", at: T0 });
    expect(joined.timeline[1].count).toBe(21);
  });

  it("returns the same object when nothing is due", () => {
    const d = createInitialData(T0);
    expect(tick(d, T0 + SEC)).toBe(d);
  });

  it("reminds aggregators without an agent in the thread but not over MCP", () => {
    const d = tick(createInitialData(T0), T0 + 20 * MIN); // Sahab's AC-1036 passes 90%
    expect(d.aggregatorCases["AC-1036"].remindersSent).toBe(3);
    expect(d.aggregatorCases["AC-1036"].thread.at(-1)?.kind).toBe("reminder");
    expect(d.mcpLog.filter((m) => m.tool === "reminder")).toHaveLength(0);
  });
});

describe("escalateFromChat", () => {
  it.each([
    ["ORD-77812", 5],
    ["ORD-77544", 1],
    ["ORD-76102", 3],
  ] as const)(
    "opens the fault order %s points to (scenario %i)",
    (orderId, scenarioId) => {
      const d = escalateFromChat(
        createInitialData(T0),
        { orderId, text: "It isn't working", locale: "en", channel: "chat" },
        T0,
      );
      expect(d.cases[d.chat.caseId!].scenarioId).toBe(scenarioId);
    },
  );
});
