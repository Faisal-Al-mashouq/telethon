import { describe, expect, it } from "vitest";
import { triggerScenario } from "@/data/engine";
import {
  MIN,
  T0,
  novaApproved,
  novaFixed,
  novaInReview,
  rejected,
  seeded,
} from "./__tests__/world";
import {
  incidentCases,
  incidentRows,
  incidentStage,
  languageCounts,
  sentCount,
  soobTeam,
  timelineSteps,
  updateStatus,
} from "./select";

const kinds = (steps: ReturnType<typeof timelineSteps>) =>
  steps.map((s) => [s.kind, s.done ? "done" : "pending"]);

describe("incidentCases and incidentStage", () => {
  it("lists every grouped case, first report first", () => {
    const d = seeded();
    const cases = incidentCases(d, d.incidents["INC-0409"]);
    expect(cases.map((c) => c.id)).toEqual([
      "CR-24818",
      "CR-24820",
      "CR-24823",
    ]);
  });

  it("follows the cases from review to the owner to fixed", () => {
    expect(incidentStage(seeded(), seeded().incidents["INC-0409"], T0)).toBe(
      "review",
    );
    const approved = novaApproved();
    expect(incidentStage(approved.d, approved.incident, T0 + 3 * MIN)).toBe(
      "with_owner",
    );
    const fixed = novaFixed();
    expect(incidentStage(fixed.d, fixed.incident, T0 + 30 * MIN)).toBe("fixed");
    const r = rejected();
    expect(incidentStage(r.d, r.incident, T0 + 2 * MIN)).toBe("rejected");
  });
});

describe("customer updates", () => {
  it("tracks what each customer has been sent", () => {
    const review = novaInReview(4);
    const first = review.incident.caseIds[0];
    expect(updateStatus(review.d, first)).toBe("pending");
    const approved = novaApproved(4);
    expect(updateStatus(approved.d, first)).toBe("ack");
    expect(sentCount(approved.d, approved.incident, "ack")).toBe(4);
    expect(sentCount(approved.d, approved.incident, "fixed")).toBe(0);
    const fixed = novaFixed(4);
    expect(updateStatus(fixed.d, first)).toBe("fixed");
    expect(sentCount(fixed.d, fixed.incident, "fixed")).toBe(4);
  });

  it("counts customers by the language they get updates in", () => {
    const d = seeded();
    const counts = languageCounts(d, d.incidents["INC-0409"]);
    expect(counts.en + counts.ar).toBe(3);
    const { d: big, incident } = novaInReview(22);
    const c = languageCounts(big, incident);
    expect(c.en + c.ar).toBe(22);
    expect(c.en).toBeGreaterThan(0);
    expect(c.ar).toBeGreaterThan(0);
  });
});

describe("timelineSteps", () => {
  it("shows the five key events, upcoming ones pending", () => {
    const d = seeded();
    expect(kinds(timelineSteps(d, d.incidents["INC-0409"]))).toEqual([
      ["first_report", "done"],
      ["grouped", "done"],
      ["approved", "pending"],
      ["sent", "pending"],
      ["fixed", "pending"],
    ]);
  });

  it("keeps the AI's confidence on the events it judged", () => {
    const d = seeded();
    const [first] = timelineSteps(d, d.incidents["INC-0409"]);
    expect(first.done?.confidence).toBeGreaterThan(0);
  });

  it("fills in approval, sending, the agent's pickup and the fix", () => {
    const { d, incident } = novaFixed(3);
    // The agent acknowledges only when ticking; add it by hand to check its place.
    incident.timeline.push({
      kind: "acknowledged",
      at: T0 + 5 * MIN,
      by: "nova-agent",
      actor: "agent",
    });
    const steps = timelineSteps(d, incident);
    expect(kinds(steps)).toEqual([
      ["first_report", "done"],
      ["grouped", "done"],
      ["approved", "done"],
      ["sent", "done"],
      ["acknowledged", "done"],
      ["fixed", "done"],
      ["notified", "done"],
    ]);
    expect(steps[2].done).toMatchObject({ by: "layla", actor: "human" });
    expect(steps[1].done?.count).toBe(3);
    expect(steps[6].done?.count).toBe(3);
  });

  it("ends at the rejection when a reviewer rejects the verdict", () => {
    const { d, incident } = rejected();
    const steps = timelineSteps(d, incident);
    expect(kinds(steps)).toEqual([
      ["first_report", "done"],
      ["grouped", "done"],
      ["rejected", "done"],
    ]);
    expect(steps[2].done).toMatchObject({ by: "majed", actor: "human" });
    expect(steps[2].note).toBe("Retry worked");
  });
});

describe("incidentRows", () => {
  it("puts open incidents first, the least time left first, fixed ones last", () => {
    const { d: fixed } = novaFixed(3);
    // A second incident still in review: the seeded Rawabi one.
    const rows = incidentRows(fixed, T0 + 30 * MIN);
    expect(rows.map((r) => [r.incident.id, r.stage])).toEqual([
      ["INC-0409", "review"],
      [expect.stringMatching(/^INC-/), "fixed"],
    ]);
    expect(rows[1].aggregatorCase?.stoppedAt).toBe(T0 + 20 * MIN);
    expect(rows[0].customerCount).toBe(3);
    expect(rows[0].reviewDueAt).toBe(
      Math.min(
        ...incidentCases(fixed, rows[0].incident).map((c) => c.slaDueAt),
      ),
    );
  });

  it("is empty when nothing has been grouped", () => {
    const d = triggerScenario(seeded(), 1, T0);
    d.incidents = {};
    expect(incidentRows(d, T0)).toEqual([]);
  });
});

describe("soobTeam", () => {
  it("routes payment faults to payments and the rest to platform on-call", () => {
    expect(soobTeam(1)).toBe("payments");
    expect(soobTeam(2)).toBe("platform");
  });
});
