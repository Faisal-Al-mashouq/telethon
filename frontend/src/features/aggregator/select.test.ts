import { describe, expect, it } from "vitest";
import {
  approve,
  createInitialData,
  editVerdict,
  postFix,
  tick,
  triggerScenario,
} from "@/data/engine";
import type { DemoData } from "@/data/state";
import {
  agentActivity,
  demoApiKey,
  evidencePack,
  fixMessage,
  maskKey,
  portalCase,
  portalCases,
} from "./select";

const T0 = new Date(2026, 11, 7, 11, 0).getTime();
const SEC = 1000;

/** The seeded world plus one live Scenario 5 case that a reviewer approved to Nova. */
function withLiveNovaCase(scenario: 3 | 5 = 5) {
  let d: DemoData = triggerScenario(createInitialData(T0), scenario, T0);
  const caseId = Object.values(d.cases).find((c) => c.openedAt === T0)!.id;
  const reviewAt = T0 + 30 * SEC;
  d = tick(d, reviewAt);
  if (scenario === 3)
    d = editVerdict(
      d,
      caseId,
      { owner: "aggregator", aggregatorId: "nova" },
      "majed",
      reviewAt,
    );
  d = approve(d, caseId, "layla", reviewAt);
  const acId = d.cases[caseId].aggregatorCaseId!;
  return { d, caseId, acId, reviewAt };
}

describe("portalCases", () => {
  it("lists only this aggregator's cases, open ones before fixed ones", () => {
    const { d, acId } = withLiveNovaCase();
    const { open, fixed } = portalCases(d, "nova");
    expect(open.map((a) => a.id)).toEqual([acId]);
    expect(fixed.map((a) => a.id)).toEqual(["AC-1031"]);
    expect([...open, ...fixed].every((a) => a.aggregatorId === "nova")).toBe(
      true,
    );
  });

  it("is empty for the open list when nothing is waiting", () => {
    const { open, fixed } = portalCases(createInitialData(T0), "nova");
    expect(open).toEqual([]);
    expect(fixed).toHaveLength(1);
  });
});

describe("portalCase", () => {
  it("finds this aggregator's case and hides other aggregators' cases", () => {
    const d = createInitialData(T0);
    expect(portalCase(d, "nova", "AC-1031")?.id).toBe("AC-1031");
    expect(portalCase(d, "nova", "AC-1036")).toBeUndefined();
    expect(portalCase(d, "nova", "AC-0000")).toBeUndefined();
  });
});

describe("evidencePack", () => {
  it("carries the verdict, who approved it and the evidence, with no customer data", () => {
    const { d, acId, reviewAt } = withLiveNovaCase();
    const pack = evidencePack(d, d.aggregatorCases[acId]);
    expect(pack.verdict.title.en).toMatch(/SM-DP\+/);
    expect(pack.verdict.confidence).toBe(0.92);
    expect(pack.approval).toEqual({ by: "layla", at: reviewAt });
    expect(pack.customerCount).toBe(1);
    expect(pack.evidence.trace.length).toBeGreaterThan(0);
    const serialized = JSON.stringify(pack);
    for (const c of Object.values(d.customers)) {
      expect(serialized).not.toContain(c.phone);
      expect(serialized).not.toContain(c.name.en);
    }
    expect(serialized).not.toContain("customerId");
    expect(serialized).not.toContain("orderId");
  });

  it("keeps only the log lines from the aggregator's services, or above info", () => {
    const { d, acId } = withLiveNovaCase();
    const { logs } = evidencePack(d, d.aggregatorCases[acId]).evidence;
    expect(logs.map((l) => l.service)).toEqual(["soob-esim", "soob-esim"]);
    expect(logs.some((l) => l.message.includes("activation code"))).toBe(false);
  });

  it("compares the owner with the other aggregators as one total, never by name", () => {
    const { d, acId } = withLiveNovaCase();
    const pack = evidencePack(d, d.aggregatorCases[acId]);
    expect(pack.peers).toMatchObject({
      own: { ok: 0, total: 23 },
      others: { ok: 61, total: 63 },
    });
    expect(pack.evidence.peers).toBeUndefined();
    expect(JSON.stringify(pack)).not.toMatch(/rawabi|sahab/i);
  });

  it("has no comparison when the scenario has none", () => {
    const { d, acId } = withLiveNovaCase(3);
    expect(evidencePack(d, d.aggregatorCases[acId]).peers).toBeUndefined();
  });

  it("says when a Soob reviewer edited the AI's verdict", () => {
    const { d, acId } = withLiveNovaCase(3);
    const pack = evidencePack(d, d.aggregatorCases[acId]);
    expect(pack.editedBy).toBe("majed");
    expect(pack.verdict.owner).toBe("aggregator");
    expect(pack.verdict.confidence).toBeLessThan(0.6);
  });
});

describe("fixMessage", () => {
  it("returns the fix posted on a case", () => {
    const { d, acId, reviewAt } = withLiveNovaCase();
    expect(fixMessage(d.aggregatorCases[acId])).toBeUndefined();
    const fixed = postFix(
      d,
      acId,
      { by: "nova-ops", note: "Released the profiles" },
      reviewAt + 60 * SEC,
    );
    expect(fixMessage(fixed.aggregatorCases[acId])).toMatchObject({
      author: "nova-ops",
      body: { en: "Released the profiles" },
    });
  });
});

describe("agentActivity", () => {
  it("lists this aggregator's MCP traffic, newest first", () => {
    const { d, reviewAt } = withLiveNovaCase();
    const later = tick(d, reviewAt + 10 * SEC);
    const log = agentActivity(later, "nova");
    expect(log[0].tool).toBe("get_evidence");
    expect(log.at(-1)?.tool).toBe("notify_new_case");
    expect(log.map((a) => a.at)).toEqual(
      [...log.map((a) => a.at)].sort((a, b) => b - a),
    );
    expect(agentActivity(later, "sahab")).toEqual([]);
  });
});

describe("demo API key", () => {
  it("is stable per aggregator and masks all but its prefix and last four", () => {
    const key = demoApiKey("nova");
    expect(key).toBe(demoApiKey("nova"));
    expect(key).not.toBe(demoApiKey("rawabi"));
    expect(key.startsWith("crk_demo_")).toBe(true);
    const masked = maskKey(key);
    expect(masked.startsWith("crk_demo_")).toBe(true);
    expect(masked.endsWith(key.slice(-4))).toBe(true);
    expect(masked).toContain("••••");
    expect(masked).not.toContain(key.slice(9, -4));
  });
});
