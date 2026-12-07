"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { useMemo, useState } from "react";
import { Chip } from "@/components/ui/Chip";
import { aggregators } from "@/data/fixtures";
import type { AggregatorScore } from "@/data/selectors";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { formatDuration, formatNumber } from "@/lib/format";
import {
  columnValue,
  sortRows,
  worstIds,
  type ScoreColumn,
  type SortDir,
  type SortKey,
} from "./select";

const barColumns = [
  "openCases",
  "avgFixMinutes",
  "slaBreaches",
  "repeatIssues",
] as const satisfies readonly ScoreColumn[];

/** One row per aggregator; the weakest value in each column is marked. */
export function AggregatorTable({ rows }: { rows: AggregatorScore[] }) {
  const t = useT("scorecard");
  const l = useL();
  const { locale } = useLocale();
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({
    key: "slaBreaches",
    dir: "desc",
  });

  const sorted = useMemo(
    () =>
      sortRows(rows, sort.key, sort.dir, {
        name: (id) => l(aggregators[id].name),
        slaHours: (id) => aggregators[id].slaHours,
      }),
    [rows, sort, l],
  );
  const worst = useMemo(
    () =>
      Object.fromEntries(
        barColumns.map((c) => [c, worstIds(rows, c)]),
      ) as Record<(typeof barColumns)[number], Set<string>>,
    [rows],
  );
  const max = useMemo(
    () =>
      Object.fromEntries(
        barColumns.map((c) => [
          c,
          Math.max(0, ...rows.map((r) => columnValue(r, c) ?? 0)),
        ]),
      ) as Record<(typeof barColumns)[number], number>,
    [rows],
  );

  const onSort = (key: SortKey) =>
    setSort((s) =>
      s.key === key
        ? { key, dir: s.dir === "asc" ? "desc" : "asc" }
        : { key, dir: key === "name" ? "asc" : "desc" },
    );

  const header = (key: SortKey, align: "start" | "end" = "end") => (
    <SortHeader
      label={t(`aggregators.columns.${key}`)}
      active={sort.key === key}
      dir={sort.dir}
      align={align}
      onSort={() => onSort(key)}
    />
  );

  const fix = (minutes: number) => formatDuration(minutes * 60_000, locale);
  const count = (n: number) => formatNumber(n, locale);

  return (
    <section
      aria-labelledby="aggregators-heading"
      className="rounded-lg border border-line bg-surface shadow-e1"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-5 pt-4 pb-3">
        <h2 id="aggregators-heading" className="text-md font-semibold">
          {t("aggregators.heading")}
        </h2>
        <p className="flex items-center gap-2 text-sm text-fg-muted">
          <span aria-hidden="true" className="h-1 w-4 rounded-full bg-danger" />
          {t("aggregators.legend")}
        </p>
      </div>

      <table className="w-full table-fixed border-collapse text-base">
        <caption className="sr-only">{t("aggregators.caption")}</caption>
        <colgroup>
          <col className="w-[15%]" />
          <col className="w-[15%]" />
          <col />
          <col />
          <col className="w-[10%]" />
          <col />
          <col />
          <col className="w-[8%]" />
        </colgroup>
        <thead>
          <tr className="border-y border-line bg-sunk text-sm text-fg-muted">
            {header("name", "start")}
            <th scope="col" className="px-5 py-2 text-start font-medium">
              {t("aggregators.columns.agent")}
            </th>
            {header("openCases")}
            {header("avgFixMinutes")}
            {header("slaHours")}
            {header("slaBreaches")}
            {header("repeatIssues")}
            {header("closedCases")}
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => {
            const agg = aggregators[row.aggregatorId];
            return (
              <tr
                key={row.aggregatorId}
                className="border-b border-line last:border-b-0"
              >
                <th
                  scope="row"
                  className="truncate px-5 py-3.5 text-start font-medium text-fg"
                >
                  {l(agg.name)}
                </th>
                <td className="px-5 py-3.5">
                  {agg.agentConnected ? (
                    <Chip tone="success" dot>
                      {t("aggregators.agentConnected")}
                    </Chip>
                  ) : (
                    <Chip tone="neutral">{t("aggregators.agentManual")}</Chip>
                  )}
                </td>
                {(["openCases", "avgFixMinutes"] as const).map((c) => (
                  <BarCell
                    key={c}
                    value={columnValue(row, c)}
                    max={max[c]}
                    worst={worst[c].has(row.aggregatorId)}
                    format={c === "avgFixMinutes" ? fix : count}
                    wide={c === "avgFixMinutes"}
                  />
                ))}
                <td className="tabular px-5 py-3.5 text-end text-fg-muted">
                  {t("aggregators.hours", { count: agg.slaHours })}
                </td>
                {(["slaBreaches", "repeatIssues"] as const).map((c) => (
                  <BarCell
                    key={c}
                    value={columnValue(row, c)}
                    max={max[c]}
                    worst={worst[c].has(row.aggregatorId)}
                    format={count}
                  />
                ))}
                <td className="tabular px-5 py-3.5 text-end text-fg">
                  {count(row.closedCases)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

function SortHeader({
  label,
  active,
  dir,
  align,
  onSort,
}: {
  label: string;
  active: boolean;
  dir: SortDir;
  align: "start" | "end";
  onSort: () => void;
}) {
  const Arrow = dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <th
      scope="col"
      aria-sort={
        active ? (dir === "asc" ? "ascending" : "descending") : undefined
      }
      className={cn(
        "px-3 py-1 font-medium",
        align === "end" ? "text-end" : "text-start",
      )}
    >
      <button
        type="button"
        onClick={onSort}
        className={cn(
          "group inline-flex items-center gap-1 rounded-sm px-2 py-1 whitespace-nowrap transition-colors hover:text-fg",
          align === "end" && "flex-row-reverse",
          active && "text-fg",
        )}
      >
        <span>{label}</span>
        <Arrow
          aria-hidden="true"
          className={cn(
            "size-3.5 shrink-0",
            active ? "opacity-100" : "opacity-0 group-hover:opacity-40",
          )}
        />
      </button>
    </th>
  );
}

/** A number with a thin bar scaled to the column's largest value. */
function BarCell({
  value,
  max,
  worst,
  format,
  wide = false,
}: {
  value: number | null;
  max: number;
  worst: boolean;
  format: (n: number) => string;
  /** Durations need more room than counts. */
  wide?: boolean;
}) {
  const t = useT("scorecard");
  if (value === null) {
    return (
      <td className="px-5 py-3.5 text-end text-sm text-fg-subtle">
        {t("notEnough")}
      </td>
    );
  }
  const share = max > 0 ? value / max : 0;
  return (
    <td data-worst={worst || undefined} className="px-5 py-3.5">
      <div className="flex items-center justify-end gap-3">
        <span aria-hidden="true" className="relative h-1 w-14 shrink-0">
          {share > 0 && (
            <span
              className={cn(
                "absolute inset-y-0 start-0 rounded-full",
                worst ? "bg-danger" : "bg-fg-subtle/35",
              )}
              style={{ width: `${Math.max(share * 100, 6)}%` }}
            />
          )}
        </span>
        <span
          className={cn(
            "tabular text-end",
            wide ? "min-w-[4.5rem]" : "min-w-[2rem]",
            worst ? "font-semibold text-danger-fg" : "text-fg",
          )}
        >
          {format(value)}
          {worst && (
            <span className="sr-only"> ({t("aggregators.worst")})</span>
          )}
        </span>
      </div>
    </td>
  );
}
