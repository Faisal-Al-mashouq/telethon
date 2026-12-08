"use client";

import { ArrowDown, GitCommitHorizontal, Timer } from "lucide-react";
import type { SignalState } from "@/features/sentinel/types";
import { formatLatency } from "@/features/sentinel/format";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { formatDuration, formatNumber } from "@/lib/format";
import { aggregatorName, formatRate } from "../format";
import type { IncidentView } from "../stagedSentinel";
import { BigNumber } from "./BigNumber";
import { DotGrid } from "./DotGrid";
import { Eyebrow, LiveRegion, SideRegion } from "./StagePanel";

/** The owner as a chip: an aggregator, in the aggregator purple the product uses. */
export function OwnerTag({
  aggregatorId,
  className,
}: {
  aggregatorId: string;
  className?: string;
}) {
  const { locale } = useLocale();
  return (
    <span
      className={cn(
        "inline-flex items-center gap-3 rounded-full border border-agg-line bg-agg-soft px-5 py-1.5 text-[28px] font-semibold text-agg-fg",
        className,
      )}
    >
      <span aria-hidden className="size-3 rounded-full bg-agg" />
      {aggregatorName(aggregatorId, locale)}
    </span>
  );
}

function RateBar({
  label,
  value,
  max,
  tone,
}: {
  label: string;
  value: number;
  max: number;
  tone: "danger" | "muted";
}) {
  const { locale } = useLocale();
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-4">
        <span className="text-[22px] text-fg-muted">{label}</span>
        <span
          className={cn(
            "tabular text-[40px] font-semibold",
            tone === "danger" ? "text-danger-fg" : "text-fg-muted",
          )}
        >
          {formatRate(value, locale)}
        </span>
      </div>
      <div className="h-4 overflow-hidden rounded-full bg-sunk">
        <div
          className={cn(
            "h-full rounded-full",
            tone === "danger" ? "bg-danger" : "bg-line-strong",
          )}
          style={{ width: `${Math.max(2, (value / max) * 100)}%` }}
        />
      </div>
    </div>
  );
}

const signalTone: Record<SignalState, string> = {
  high: "bg-danger-soft text-danger-fg border-danger-line",
  normal: "bg-success-soft text-success-fg border-success-line",
  na: "bg-sunk text-fg-muted border-line",
};

/**
 * Frame 1: the 312 customers as dots filling in, the one phone group failing at 18.0 % against
 * 2.0 % elsewhere, how fast Sentinel saw it, and the change at Nova five minutes before.
 * The side column shows how Sentinel placed the fault: cell normal, phone group high, line normal.
 */
export function DetectStep({
  incident,
  reveal,
  motion,
}: {
  incident: IncidentView | undefined;
  reveal: number;
  motion: boolean;
}) {
  const t = useT("demo");
  const l = useL();
  const { locale } = useLocale();
  const count = incident?.count ?? 0;
  const signals: { key: "cell" | "cohort" | "line"; state: SignalState }[] = [
    { key: "cell", state: incident?.triangulation.cell ?? "na" },
    { key: "cohort", state: incident?.triangulation.cohort ?? "na" },
    { key: "line", state: incident?.triangulation.line ?? "na" },
  ];
  const signalWord = (s: SignalState) =>
    s === "high"
      ? t("steps.detect.high")
      : s === "normal"
        ? t("steps.detect.normal")
        : "–";

  return (
    <>
      <LiveRegion>
        <div className="flex flex-wrap items-center gap-5">
          {incident && <OwnerTag aggregatorId={incident.ownerAggregatorId} />}
          {incident && (
            // Tokens (model, firmware, pool) arrive isolated, so the label reads right either way.
            <bdi className="text-[30px] font-medium text-fg" data-cohort>
              {l(incident.cohortLabel)}
            </bdi>
          )}
        </div>
        <div className="flex items-start gap-10">
          <DotGrid
            failing={count}
            reveal={reveal}
            motion={motion}
            label={t("steps.detect.number", {
              count,
              rate: formatRate(incident?.rate ?? 0, locale),
              baseline: formatRate(incident?.baseline ?? 0, locale),
            })}
          />
          <div className="flex min-w-0 flex-1 flex-col gap-7">
            <div className="flex flex-col gap-2">
              <BigNumber
                value={count}
                format={(n) => formatNumber(n, locale)}
                reveal={reveal}
                motion={motion}
                durationMs={1200}
                className="text-[140px] text-danger-fg"
              />
              <span className="text-[28px] text-fg-muted">
                {t("steps.detect.affected")}
              </span>
            </div>
            {incident && (
              <div className="flex flex-col gap-4">
                <RateBar
                  label={t("steps.detect.rate")}
                  value={incident.rate}
                  max={incident.rate}
                  tone="danger"
                />
                <RateBar
                  label={t("steps.detect.elsewhere")}
                  value={incident.baseline}
                  max={incident.rate}
                  tone="muted"
                />
                <span className="tabular text-[22px] text-fg-muted" dir="ltr">
                  {t("steps.detect.sample", {
                    n: formatNumber(incident.n, locale),
                  })}
                </span>
              </div>
            )}
          </div>
        </div>
        {incident && (
          <div className="flex flex-col gap-3 text-[28px]">
            <p className="flex items-center gap-3 font-semibold">
              <Timer aria-hidden className="size-8 text-accent-fg" />
              {t("steps.detect.detectedIn", {
                latency: formatLatency(incident.detectionLatencyMs, locale),
              })}
            </p>
            {incident.linkedChange && (
              <p className="flex items-center gap-3">
                <GitCommitHorizontal
                  aria-hidden
                  className="size-8 shrink-0 text-warning-fg"
                />
                <span className="min-w-0 truncate">
                  {l(incident.linkedChange.summary)}
                </span>
                <span className="shrink-0 font-semibold text-warning-fg">
                  {t("steps.detect.linked", {
                    lead: formatDuration(incident.linkedChange.leadMs, locale),
                  })}
                </span>
              </p>
            )}
          </div>
        )}
      </LiveRegion>
      <SideRegion>
        <Eyebrow>{t("steps.detect.where")}</Eyebrow>
        <ul className="flex flex-col gap-4">
          {signals.map(({ key, state }) => (
            <li
              key={key}
              className="flex items-center justify-between gap-6 rounded-[20px] bg-surface px-7 py-5 shadow-e1"
            >
              <span className="text-[32px] font-medium">
                {t(`steps.detect.${key}`)}
              </span>
              <span
                data-signal={state}
                className={cn(
                  "rounded-full border px-5 py-1 text-[26px] font-semibold",
                  signalTone[state],
                )}
              >
                {signalWord(state)}
              </span>
            </li>
          ))}
        </ul>
        <ArrowDown aria-hidden className="mx-auto size-12 text-fg-subtle" />
        <div className="flex flex-col items-start gap-3">
          <span className="text-[22px] font-semibold text-fg-muted uppercase">
            {t("steps.detect.owner")}
          </span>
          {incident && (
            <OwnerTag
              aggregatorId={incident.ownerAggregatorId}
              className="px-7 py-3 text-[40px]"
            />
          )}
        </div>
      </SideRegion>
    </>
  );
}
