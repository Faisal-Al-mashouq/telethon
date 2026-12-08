import { describe, expect, it } from "vitest";
import {
  esimAwaitingSnapshot,
  esimDone,
  esimIncident,
  esimRunning,
  fullDemoSnapshot,
  openingSnapshot,
  paymentIncident,
  silentIncident,
} from "@/test/sentinelFixture";
import {
  finishedRemediations,
  newIncidentIds,
  progress,
  ruleLabelKey,
  selectedIncident,
  sortIncidents,
} from "./select";
import type { SentinelSnapshot } from "./types";

const withIncidents = (
  incidents: SentinelSnapshot["incidents"],
): SentinelSnapshot => ({ ...esimAwaitingSnapshot, incidents });

describe("selectedIncident", () => {
  it("returns the clicked incident while it exists", () => {
    expect(selectedIncident(esimAwaitingSnapshot, "inc_001")?.id).toBe(
      "inc_001",
    );
  });

  it("falls back to the newest open incident", () => {
    expect(selectedIncident(esimAwaitingSnapshot, undefined)?.id).toBe(
      "inc_002",
    );
    expect(selectedIncident(esimAwaitingSnapshot, "inc_999")?.id).toBe(
      "inc_002",
    );
  });

  it("prefers a fixing incident over a newer fixed one", () => {
    const fixedLater = {
      ...paymentIncident,
      openedAt: esimRunning.openedAt + 1,
    };
    expect(
      selectedIncident(withIncidents([fixedLater, esimRunning]), undefined)?.id,
    ).toBe("inc_002");
  });

  it("keeps the newest resolved incident on screen when all are fixed", () => {
    const older = { ...paymentIncident, id: "inc_000", openedAt: 1 };
    expect(
      selectedIncident(withIncidents([older, paymentIncident]), undefined)?.id,
    ).toBe("inc_001");
  });

  it("is undefined with no incidents", () => {
    expect(selectedIncident(openingSnapshot, undefined)).toBeUndefined();
    expect(selectedIncident(undefined, "inc_001")).toBeUndefined();
  });
});

describe("progress", () => {
  it("splits the bar into verified, checking, to a person and waiting", () => {
    expect(progress(esimRunning.remediation)).toEqual({
      total: 312,
      done: 140,
      verified: 140,
      verifying: 60,
      escalated: 0,
      pending: 112,
      started: true,
    });
  });

  it("counts escalations as done but never as verified", () => {
    const p = progress(esimDone.remediation);
    expect(p.done).toBe(312);
    expect(p.verified).toBe(309);
    expect(p.escalated).toBe(3);
  });

  it("isn't started while waiting for approval", () => {
    expect(progress(esimIncident.remediation).started).toBe(false);
  });
});

describe("sortIncidents", () => {
  it("puts open and fixing incidents first, newest first within each", () => {
    const sorted = sortIncidents([
      paymentIncident,
      esimRunning,
      silentIncident,
    ]);
    expect(sorted.map((i) => i.id)).toEqual(["inc_003", "inc_002", "inc_001"]);
  });
});

describe("newIncidentIds", () => {
  it("lists incidents the previous snapshot didn't have, newest first", () => {
    expect(newIncidentIds(esimAwaitingSnapshot, fullDemoSnapshot)).toEqual([
      "inc_003",
    ]);
  });

  it("is empty without a previous snapshot", () => {
    expect(newIncidentIds(undefined, fullDemoSnapshot)).toEqual([]);
  });
});

describe("finishedRemediations", () => {
  it("names incidents whose fix just finished", () => {
    const before = withIncidents([esimRunning]);
    const after = withIncidents([esimDone]);
    expect(finishedRemediations(before, after)).toEqual(["inc_002"]);
    expect(finishedRemediations(after, after)).toEqual([]);
  });
});

describe("ruleLabelKey", () => {
  it("points at the rule's name", () => {
    expect(ruleLabelKey("SIL-01")).toBe("rule.SIL-01");
  });
});
