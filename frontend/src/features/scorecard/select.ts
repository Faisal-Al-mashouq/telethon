// Read-side rules for the scorecard: which numbers are trustworthy, which is worst, row order.

import type { AggregatorScore } from "@/data/selectors";

/** Below this many samples a rate or an average says more about luck than performance. */
export const MIN_SAMPLES = 5;

export type ScoreColumn =
  | "openCases"
  | "avgFixMinutes"
  | "slaBreaches"
  | "repeatIssues"
  | "closedCases";

export type SortKey = "name" | "slaHours" | ScoreColumn;
export type SortDir = "asc" | "desc";

/** Columns where a higher number is a worse result. Closed cases is volume, not quality. */
const higherIsWorse: ReadonlySet<ScoreColumn> = new Set([
  "openCases",
  "avgFixMinutes",
  "slaBreaches",
  "repeatIssues",
]);

/** The rate, or null when it rests on too few samples to show as a percentage. */
export function reliableRate(rate: number, samples: number): number | null {
  return samples >= MIN_SAMPLES && Number.isFinite(rate) ? rate : null;
}

/** A row's value in a column, or null when it rests on too few closed cases. */
export function columnValue(
  row: AggregatorScore,
  column: ScoreColumn,
): number | null {
  if (column !== "avgFixMinutes") return row[column];
  return reliableRate(row.avgFixMinutes, row.closedCases);
}

/** The aggregators with the worst value in a column; none when nobody stands out. */
export function worstIds(
  rows: AggregatorScore[],
  column: ScoreColumn,
): Set<string> {
  if (!higherIsWorse.has(column)) return new Set();
  const values = rows.map((r) => ({
    id: r.aggregatorId,
    v: columnValue(r, column),
  }));
  const known = values.filter(
    (x): x is { id: string; v: number } => x.v !== null,
  );
  const max = Math.max(...known.map((x) => x.v));
  const min = Math.min(...known.map((x) => x.v));
  if (known.length < 2 || max <= 0 || max === min) return new Set();
  return new Set(known.filter((x) => x.v === max).map((x) => x.id));
}

/** Rows ordered by one column; missing values go last, ties go by name. */
export function sortRows(
  rows: AggregatorScore[],
  key: SortKey,
  dir: SortDir,
  lookup: { name: (id: string) => string; slaHours: (id: string) => number },
): AggregatorScore[] {
  const sign = dir === "asc" ? 1 : -1;
  const byName = (a: AggregatorScore, b: AggregatorScore) =>
    lookup.name(a.aggregatorId).localeCompare(lookup.name(b.aggregatorId));
  const value = (r: AggregatorScore) =>
    key === "name"
      ? null
      : key === "slaHours"
        ? lookup.slaHours(r.aggregatorId)
        : columnValue(r, key);

  return [...rows].sort((a, b) => {
    if (key === "name") return sign * byName(a, b);
    const va = value(a);
    const vb = value(b);
    if (va === null || vb === null) {
      if (va !== vb) return va === null ? 1 : -1;
      return byName(a, b);
    }
    return sign * (va - vb) || byName(a, b);
  });
}
