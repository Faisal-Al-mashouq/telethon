import { describe, expect, it } from "vitest";
import { slaRisk, sortBySlaRisk } from "./sla";

const MIN = 60_000;
const now = 1_000_000_000_000;

describe("slaRisk", () => {
  it("is breached once the due time has passed", () => {
    expect(slaRisk(now - MIN, now)).toBe("breached");
  });

  it("is critical inside the last 30 minutes", () => {
    expect(slaRisk(now + 20 * MIN, now)).toBe("critical");
  });

  it("is at risk inside the last 2 hours", () => {
    expect(slaRisk(now + 90 * MIN, now)).toBe("warning");
  });

  it("is fine with plenty of time left", () => {
    expect(slaRisk(now + 5 * 60 * MIN, now)).toBe("ok");
  });
});

describe("sortBySlaRisk", () => {
  it("puts the least remaining time first, breached cases on top", () => {
    const items = [
      { id: "later", slaDueAt: now + 300 * MIN },
      { id: "breached", slaDueAt: now - 10 * MIN },
      { id: "soon", slaDueAt: now + 10 * MIN },
    ];
    expect(sortBySlaRisk(items).map((i) => i.id)).toEqual([
      "breached",
      "soon",
      "later",
    ]);
  });

  it("does not mutate its input", () => {
    const items = [{ slaDueAt: 2 }, { slaDueAt: 1 }];
    sortBySlaRisk(items);
    expect(items[0].slaDueAt).toBe(2);
  });
});
