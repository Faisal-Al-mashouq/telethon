"use client";

import { Chip } from "@/components/ui/Chip";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";
import { formatRate } from "./format";
import type { CohortRow } from "./types";

/** The incident's cohort beside its nearest siblings: the same step fails only here. */
export function CohortTable({ rows }: { rows: CohortRow[] }) {
  const t = useT("sentinel");
  const l = useL();
  const { locale } = useLocale();
  if (rows.length === 0) return null;
  const maxRate = Math.max(...rows.map((r) => r.rate), 0.0001);

  return (
    <section
      aria-labelledby="sentinel-cohorts"
      className="rounded-lg border border-line bg-surface p-5 shadow-e1"
    >
      <h3 id="sentinel-cohorts" className="text-md font-semibold">
        {t("cohortTable.title")}
      </h3>
      <table
        aria-labelledby="sentinel-cohorts"
        className="mt-3 w-full border-collapse text-sm"
      >
        <thead>
          <tr className="text-xs text-fg-muted">
            <th scope="col" className="pb-2 text-start font-medium">
              {t("cohortTable.col.cohort")}
            </th>
            <th scope="col" className="ps-3 pb-2 text-end font-medium">
              {t("cohortTable.col.n")}
            </th>
            <th scope="col" className="ps-3 pb-2 text-end font-medium">
              {t("cohortTable.col.affected")}
            </th>
            <th scope="col" className="ps-3 pb-2 text-start font-medium">
              {t("cohortTable.col.rate")}
            </th>
            <th scope="col" className="ps-3 pb-2 text-end font-medium">
              {t("cohortTable.col.baseline")}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr
              key={i}
              data-incident={row.isIncidentCohort || undefined}
              className={cn(
                "border-t border-line",
                row.isIncidentCohort && "font-medium text-fg",
                !row.isIncidentCohort && "text-fg-muted",
              )}
            >
              <th scope="row" className="py-2 pe-2 text-start font-[inherit]">
                <span className="flex flex-wrap items-center gap-1.5">
                  {l(row.label)}
                  {row.isIncidentCohort && (
                    <Chip tone="warning">{t("cohortTable.incident")}</Chip>
                  )}
                </span>
              </th>
              <td className="tabular py-2 ps-3 text-end">
                {formatNumber(row.n, locale)}
              </td>
              <td className="tabular py-2 ps-3 text-end">
                {formatNumber(row.affected, locale)}
              </td>
              <td className="py-2 ps-3">
                <span className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="relative h-1.5 w-16 overflow-hidden rounded-full bg-sunk"
                  >
                    <span
                      className={cn(
                        "absolute inset-y-0 start-0 rounded-full",
                        row.isIncidentCohort ? "bg-warning" : "bg-fg-subtle/50",
                      )}
                      style={{ width: `${(row.rate / maxRate) * 100}%` }}
                    />
                  </span>
                  <span className="tabular">
                    {formatRate(row.rate, locale)}
                  </span>
                </span>
              </td>
              <td className="tabular py-2 ps-3 text-end">
                {formatRate(row.baseline, locale)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
