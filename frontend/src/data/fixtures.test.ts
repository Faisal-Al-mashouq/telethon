import { describe, expect, it } from "vitest";
import {
  aggregatorIds,
  aggregators,
  baselineCustomers,
  chatOrders,
  makeCustomer,
  makeOrder,
  people,
  scenarioAggregator,
  seedAggregatorCases,
  seedCases,
} from "./fixtures";

describe("fixtures", () => {
  it("gives every customer a Saudi mobile number and a name in both languages", () => {
    for (const c of baselineCustomers) {
      expect(c.phone).toMatch(/^\+9665\d{8}$/);
      expect(c.name.en && c.name.ar).toBeTruthy();
    }
  });

  it("describes chat orders in plain language without their IDs", () => {
    for (const o of chatOrders) {
      expect(o.plainLabel.en).not.toContain(o.id);
      expect(o.plainDetail.ar).not.toContain(o.id);
    }
  });

  it("prices Hana's eSIM as bought today, VAT included, in both languages", () => {
    // Her order card, her chat and L1's payments.read all say SAR 287.50 (250 + 15 % VAT).
    const esim = chatOrders.find((o) => o.id === "ORD-77812")!;
    expect(esim.plainDetail).toEqual({
      en: "Bought today · SAR 287.50",
      ar: "اشتريتها اليوم · 287.50 ر.س",
    });
    // "today" for any reset between 09:00 and 22:00 Riyadh.
    expect(esim.purchasedMinutesAgo).toBeLessThan(540);
  });

  it("words the seeded complaints of one scenario differently, in both languages", () => {
    const byScenario = new Map<number, typeof seedCases>();
    for (const s of seedCases)
      byScenario.set(s.scenarioId, [
        ...(byScenario.get(s.scenarioId) ?? []),
        s,
      ]);
    for (const [, group] of byScenario) {
      const overrides = group.filter((s) => s.statement);
      for (const s of overrides) {
        expect(s.statement!.en.trim() && s.statement!.ar.trim()).toBeTruthy();
      }
      // At most one case per scenario falls back to the scenario's own statement.
      expect(group.length - overrides.length).toBeLessThanOrEqual(1);
      for (const lang of ["en", "ar"] as const) {
        const texts = overrides.map((s) => s.statement![lang]);
        expect(new Set(texts).size).toBe(texts.length);
      }
    }
  });

  it("links every seeded aggregator case to a seeded case of the same scenario", () => {
    for (const ac of seedAggregatorCases) {
      const source = seedCases.find((c) => c.id === ac.sourceCaseId);
      expect(source?.scenarioId).toBe(ac.scenarioId);
      expect(aggregators[ac.aggregatorId]).toBeDefined();
    }
  });

  it("maps every scenario to a known aggregator", () => {
    for (const id of Object.values(scenarioAggregator))
      expect(aggregatorIds).toContain(id);
  });

  it("knows the person behind every connected agent", () => {
    for (const a of Object.values(aggregators)) {
      if (a.agentConnected) expect(people[`${a.id}-agent`]?.kind).toBe("agent");
    }
  });

  it("generates the same customer for the same index, with a unique id", () => {
    expect(makeCustomer(3)).toEqual(makeCustomer(3));
    expect(makeCustomer(3).id).not.toBe(makeCustomer(4).id);
    expect(makeOrder("ORD-1", "g001", 5).aggregatorId).toBe("nova");
  });
});
