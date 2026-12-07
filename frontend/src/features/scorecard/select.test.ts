import { describe, expect, it } from "vitest";
import type { AggregatorScore } from "@/data/selectors";
import {
  MIN_SAMPLES,
  columnValue,
  reliableRate,
  sortRows,
  worstIds,
} from "./select";

const row = (
  aggregatorId: string,
  over: Partial<AggregatorScore> = {},
): AggregatorScore => ({
  aggregatorId,
  openCases: 0,
  avgFixMinutes: 60,
  slaBreaches: 0,
  repeatIssues: 0,
  closedCases: 10,
  ...over,
});

const rows = [
  row("nova", { slaBreaches: 1, avgFixMinutes: 96, openCases: 2 }),
  row("rawabi", { slaBreaches: 3, avgFixMinutes: 212 }),
  row("sahab", { slaBreaches: 4, avgFixMinutes: 455, openCases: 2 }),
];
const names: Record<string, string> = {
  nova: "Nova",
  rawabi: "Rawabi",
  sahab: "Sahab",
};
const sla: Record<string, number> = { nova: 4, rawabi: 6, sahab: 8 };
const lookup = {
  name: (id: string) => names[id],
  slaHours: (id: string) => sla[id],
};
const ids = (r: AggregatorScore[]) => r.map((x) => x.aggregatorId);

describe("reliableRate", () => {
  it("keeps a rate that rests on enough samples", () => {
    expect(reliableRate(0.68, 4820)).toBe(0.68);
    expect(reliableRate(0.5, MIN_SAMPLES)).toBe(0.5);
  });

  it("drops a rate built on too few samples or no samples", () => {
    expect(reliableRate(1, MIN_SAMPLES - 1)).toBeNull();
    expect(reliableRate(Number.NaN, 0)).toBeNull();
  });
});

describe("columnValue", () => {
  it("hides an average fix time that rests on too few closed cases", () => {
    expect(
      columnValue(row("x", { closedCases: 3 }), "avgFixMinutes"),
    ).toBeNull();
    expect(columnValue(row("x", { closedCases: 30 }), "avgFixMinutes")).toBe(
      60,
    );
  });

  it("passes counts through", () => {
    expect(columnValue(row("x", { slaBreaches: 2 }), "slaBreaches")).toBe(2);
  });
});

describe("worstIds", () => {
  it("picks the highest value in a column where higher is worse", () => {
    expect([...worstIds(rows, "slaBreaches")]).toEqual(["sahab"]);
    expect([...worstIds(rows, "avgFixMinutes")]).toEqual(["sahab"]);
  });

  it("marks every aggregator tied for worst", () => {
    expect([...worstIds(rows, "openCases")].sort()).toEqual(["nova", "sahab"]);
  });

  it("marks nobody when all are equal or all are zero", () => {
    expect(worstIds(rows, "repeatIssues").size).toBe(0);
    expect(
      worstIds(
        [row("a", { openCases: 2 }), row("b", { openCases: 2 })],
        "openCases",
      ).size,
    ).toBe(0);
  });

  it("never marks closed cases, where more is not worse", () => {
    const closed = [row("a", { closedCases: 5 }), row("b", { closedCases: 9 })];
    expect(worstIds(closed, "closedCases").size).toBe(0);
  });

  it("ignores averages built on too few cases", () => {
    const r = [
      row("a", { avgFixMinutes: 900, closedCases: 2 }),
      row("b", { avgFixMinutes: 100 }),
      row("c", { avgFixMinutes: 50 }),
    ];
    expect([...worstIds(r, "avgFixMinutes")]).toEqual(["b"]);
  });
});

describe("sortRows", () => {
  it("sorts by a column in either direction without changing the input", () => {
    expect(ids(sortRows(rows, "slaBreaches", "desc", lookup))).toEqual([
      "sahab",
      "rawabi",
      "nova",
    ]);
    expect(ids(sortRows(rows, "slaBreaches", "asc", lookup))).toEqual([
      "nova",
      "rawabi",
      "sahab",
    ]);
    expect(ids(rows)).toEqual(["nova", "rawabi", "sahab"]);
  });

  it("sorts by name and SLA target through the lookup", () => {
    expect(ids(sortRows(rows, "name", "desc", lookup))).toEqual([
      "sahab",
      "rawabi",
      "nova",
    ]);
    expect(ids(sortRows(rows, "slaHours", "asc", lookup))).toEqual([
      "nova",
      "rawabi",
      "sahab",
    ]);
  });

  it("breaks ties by name", () => {
    expect(ids(sortRows(rows, "repeatIssues", "desc", lookup))).toEqual([
      "nova",
      "rawabi",
      "sahab",
    ]);
  });

  it("puts values with too little data last either way", () => {
    const r = [
      row("nova", { avgFixMinutes: 10, closedCases: 1 }),
      row("rawabi", { avgFixMinutes: 200 }),
      row("sahab", { avgFixMinutes: 100 }),
    ];
    expect(ids(sortRows(r, "avgFixMinutes", "desc", lookup))).toEqual([
      "rawabi",
      "sahab",
      "nova",
    ]);
    expect(ids(sortRows(r, "avgFixMinutes", "asc", lookup))).toEqual([
      "sahab",
      "rawabi",
      "nova",
    ]);
  });
});
