import { describe, expect, it } from "vitest";
import { people } from "@/data/fixtures";
import {
  LONE_PRECASES_BY_DAY,
  PAST_INCIDENTS,
  contactsAvoided,
  customersFoundByDay,
  historyTotals,
  occurredAt,
  sarProtected,
  sortPast,
} from "./history";

const DAY = 86_400_000;
const now = Date.UTC(2026, 11, 8, 9, 0);

describe("Sentinel's sample history", () => {
  it("holds the eight incidents of the last seven days, none of them today", () => {
    expect(PAST_INCIDENTS).toHaveLength(8);
    for (const i of PAST_INCIDENTS) {
      expect(i.daysAgo).toBeGreaterThanOrEqual(1);
      expect(i.daysAgo).toBeLessThanOrEqual(7);
    }
    expect(new Set(PAST_INCIDENTS.map((i) => i.id)).size).toBe(8);
  });

  it("adds up per incident: verified plus to a person is everyone affected", () => {
    for (const i of PAST_INCIDENTS) {
      expect(i.verified + i.toPerson).toBe(i.affected);
      expect(i.contactsBeforeFix).toBeLessThanOrEqual(i.verified);
    }
  });

  it("keeps IDs short enough for the ID masker (no run of more than six digits)", () => {
    for (const i of PAST_INCIDENTS) {
      expect(i.id).toMatch(/^SEN-\d{4}-\d{4}$/);
    }
  });

  it("follows the guardrails: auto only for Soob's own fixes under the cap", () => {
    for (const i of PAST_INCIDENTS) {
      if (i.approval.kind === "auto") {
        expect(i.owner).toBe("soob");
        expect(i.affected).toBeLessThanOrEqual(200);
        expect(i.playbooks).not.toContain("PB-08");
      } else {
        expect(people[i.approval.by]?.kind).toBe("human");
      }
      if (i.owner === "aggregator" || i.playbooks.includes("PB-08")) {
        expect(i.approval.kind).toBe("person");
      }
      if (i.owner === "aggregator") expect(i.ownerAggregatorId).toBeDefined();
    }
  });

  it("names real brands only as a dimension, never as the owner", () => {
    for (const i of PAST_INCIDENTS) {
      expect(["soob", "aggregator"]).toContain(i.owner);
      expect(i.title.en).not.toMatch(/Pixel|vendor B|gw-route/);
      expect(i.title.ar).not.toMatch(/Pixel|vendor B|gw-route/);
    }
  });

  it("pins the seven-day totals", () => {
    expect(historyTotals(PAST_INCIDENTS, 11)).toEqual({
      incidents: 8,
      affected: 210,
      verified: 204,
      toPerson: 6,
      contactsAvoided: 197,
      sarProtected: 2_167,
      medianLatencyMs: 490,
      lonePrecases: 143,
      customersFound: 353,
    });
  });

  it("follows the configured cost per contact", () => {
    expect(historyTotals(PAST_INCIDENTS, 6.59).sarProtected).toBe(1_298);
  });

  it("works out one incident's avoided contacts and value the live tile's way", () => {
    const sahab = PAST_INCIDENTS.find((i) => i.id === "SEN-1206-0029")!;
    expect(contactsAvoided(sahab)).toBe(53);
    expect(sarProtected(sahab, 11)).toBe(583);
  });

  it("counts customers found per day, oldest first", () => {
    expect(LONE_PRECASES_BY_DAY).toEqual([21, 18, 24, 11, 19, 27, 23]);
    expect(customersFoundByDay(PAST_INCIDENTS)).toEqual([
      33, 32, 55, 11, 36, 108, 78,
    ]);
  });

  it("dates each incident on its day, the same way on every call", () => {
    for (const i of PAST_INCIDENTS) {
      const at = occurredAt(i, now);
      expect(Math.abs(now - i.daysAgo * DAY - at)).toBeLessThanOrEqual(
        3 * 3_600_000,
      );
      expect(occurredAt(i, now)).toBe(at);
    }
  });

  it("sorts newest first", () => {
    const sorted = sortPast(PAST_INCIDENTS, now);
    const days = sorted.map((i) => i.daysAgo);
    expect(days).toEqual([...days].sort((a, b) => a - b));
    expect(sorted).toHaveLength(8);
  });
});
