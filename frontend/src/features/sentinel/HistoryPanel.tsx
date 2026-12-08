"use client";

import { ArrowUpRight, Check, UserRound } from "lucide-react";
import Link from "next/link";
import { people } from "@/data/fixtures";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { formatDuration, formatNumber } from "@/lib/format";
import { formatLatency, formatSar } from "./format";
import {
  PAST_INCIDENTS,
  customersFoundByDay,
  historyTotals,
  sarProtected,
  sortPast,
  type PastIncident,
} from "./history";
import { SentinelOwnerChip } from "./SentinelOwnerChip";

/**
 * What Sentinel caught and fixed in the seven days before today. Sample data, marked as such,
 * and never added to today's live tiles.
 */
export function HistoryPanel({
  now,
  costPerContactSar,
  variant = "full",
  className,
}: {
  /** The snapshot clock when there is one. */
  now: number;
  costPerContactSar: number;
  /** "compact": no trend, a link to Sentinel (the Incidents page). */
  variant?: "full" | "compact";
  className?: string;
}) {
  const t = useT("sentinel");
  const { locale } = useLocale();
  const totals = historyTotals(PAST_INCIDENTS, costPerContactSar);
  const rows = sortPast(PAST_INCIDENTS, now);
  const n = (v: number) => formatNumber(v, locale);
  const stats = [
    { key: "incidents", value: n(totals.incidents) },
    { key: "affected", value: n(totals.affected) },
    { key: "verified", value: n(totals.verified), good: true },
    { key: "toPerson", value: n(totals.toPerson) },
    { key: "latency", value: formatLatency(totals.medianLatencyMs, locale) },
    { key: "value", value: formatSar(totals.sarProtected, locale) },
  ] as const;

  return (
    <section
      aria-labelledby="sentinel-history-title"
      className={cn(
        "space-y-4 rounded-lg border border-line bg-surface p-4 shadow-e1",
        className,
      )}
    >
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-2">
            <h2
              id="sentinel-history-title"
              className="text-base font-semibold text-fg"
            >
              {t(
                variant === "compact" ? "history.titleFound" : "history.title",
              )}
            </h2>
            <span
              title={t("history.sampleTitle")}
              className="inline-flex h-4 shrink-0 items-center rounded-[5px] px-1 text-[10px] leading-none font-semibold whitespace-nowrap text-fg-muted ring-1 ring-line-strong ring-inset"
            >
              {t("history.sample")}
            </span>
          </div>
          <p className="text-sm text-fg-muted">{t("history.intro")}</p>
        </div>
        {variant === "compact" ? (
          <Link
            href={`/${locale}/sentinel`}
            className="inline-flex items-center gap-1 rounded-sm text-sm font-medium text-accent-fg hover:underline"
          >
            {t("history.open")}
            <ArrowUpRight
              aria-hidden="true"
              className="size-4 rtl:-scale-x-100"
            />
          </Link>
        ) : (
          <DayBars values={customersFoundByDay(PAST_INCIDENTS)} />
        )}
      </header>

      <dl className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {stats.map((s) => (
          <div key={s.key} className="min-w-0 rounded-md bg-sunk px-3 py-2">
            <dt className="truncate text-xs text-fg-muted">
              {t(`history.stat.${s.key}`)}
            </dt>
            <dd
              className={cn(
                "tabular text-lg leading-7 font-semibold",
                "good" in s && s.good ? "text-success-fg" : "text-fg",
              )}
            >
              {s.value}
            </dd>
          </div>
        ))}
      </dl>
      <p className="tabular text-xs text-fg-subtle">
        {t("history.footnote", {
          lone: totals.lonePrecases,
          found: totals.customersFound,
          cost: costPerContactSar,
        })}
      </p>

      <table
        aria-label={t("history.label")}
        className="w-full border-collapse text-sm"
      >
        <thead>
          <tr className="border-b border-line text-xs text-fg-muted">
            {(
              [
                "when",
                "incident",
                "customers",
                "fix",
                "approval",
                "value",
              ] as const
            ).map((col) => (
              <th
                key={col}
                scope="col"
                className={cn(
                  "px-2 py-1.5 font-medium whitespace-nowrap",
                  col === "customers" || col === "fix" || col === "value"
                    ? "text-end"
                    : "text-start",
                )}
              >
                {t(`history.col.${col}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((i) => (
            <PastIncidentRow
              key={i.id}
              incident={i}
              costPerContactSar={costPerContactSar}
            />
          ))}
        </tbody>
      </table>
    </section>
  );
}

export function PastIncidentRow({
  incident: i,
  costPerContactSar,
}: {
  incident: PastIncident;
  costPerContactSar: number;
}) {
  const t = useT("sentinel");
  const l = useL();
  const { locale } = useLocale();
  const n = (v: number) => formatNumber(v, locale);
  const approver =
    i.approval.kind === "person" ? people[i.approval.by] : undefined;
  return (
    <tr
      data-incident={i.id}
      className="border-b border-line align-top last:border-b-0"
    >
      <td className="px-2 py-2 whitespace-nowrap text-fg-muted">
        {t("history.daysAgo", { count: i.daysAgo })}
      </td>
      <td className="w-full max-w-0 px-2 py-2">
        <p className="truncate font-medium text-fg" title={l(i.title)}>
          {l(i.title)}
        </p>
        <p className="flex min-w-0 items-center gap-2 text-xs text-fg-subtle">
          <SentinelOwnerChip
            owner={i.owner}
            aggregatorId={i.ownerAggregatorId}
            quiet
          />
          <bdi dir="ltr" className="truncate font-mono">
            {i.cohort}
          </bdi>
        </p>
      </td>
      <td className="tabular px-2 py-2 text-end whitespace-nowrap">
        <span className="text-fg">{n(i.affected)}</span>
        <span className="block text-xs">
          <span className="inline-flex items-center gap-0.5 text-success-fg">
            <Check aria-hidden="true" className="size-3" />
            {t("history.verified", { count: i.verified })}
          </span>
          {i.toPerson > 0 && (
            <span className="ms-1.5 inline-flex items-center gap-0.5 text-warning-fg">
              <UserRound aria-hidden="true" className="size-3" />
              {n(i.toPerson)}
              <span className="sr-only">
                {t("history.toPerson", { count: i.toPerson })}
              </span>
            </span>
          )}
        </span>
      </td>
      <td className="tabular px-2 py-2 text-end whitespace-nowrap text-fg-muted">
        {formatDuration(i.fixMinutes * 60_000, locale)}
      </td>
      <td className="px-2 py-2 whitespace-nowrap text-fg-muted">
        {approver ? l(approver.name).split(" ")[0] : t("history.auto")}
      </td>
      <td className="tabular px-2 py-2 text-end whitespace-nowrap text-fg">
        {formatSar(sarProtected(i, costPerContactSar), locale)}
      </td>
    </tr>
  );
}

const W = 112;
const H = 32;

/** Customers found per day, oldest first; time runs left to right in both languages. */
function DayBars({ values }: { values: number[] }) {
  const t = useT("sentinel");
  const { locale } = useLocale();
  const max = Math.max(...values, 1);
  const step = W / values.length;
  const label = t("history.trend", {
    values: values
      .map((v) => formatNumber(v, locale))
      .join(locale === "ar" ? "، " : ", "),
  });
  return (
    <figure className="flex shrink-0 flex-col items-end gap-1">
      <svg
        role="img"
        aria-label={label}
        width={W}
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        direction="ltr"
        className="block"
      >
        <title>{label}</title>
        {values.map((v, i) => {
          const h = Math.max(2, (v / max) * H);
          return (
            <rect
              key={i}
              x={i * step + 2}
              y={H - h}
              width={step - 4}
              height={h}
              rx={2}
              className="fill-fg-subtle/60"
            />
          );
        })}
      </svg>
      <figcaption className="text-[11px] text-fg-subtle">
        {t("history.trendCaption")}
      </figcaption>
    </figure>
  );
}
