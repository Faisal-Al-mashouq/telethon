"use client";

import { ArrowRight } from "lucide-react";
import { AiTag } from "@/components/domain/AiTag";
import { Chip, type Tone } from "@/components/ui/Chip";
import { useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";
import { formatRate } from "./format";
import { SentinelOwnerChip } from "./SentinelOwnerChip";
import type {
  AttributionBasis,
  SentinelOwner,
  Signal,
  SignalState,
  Triangulation as TriangulationData,
} from "./types";

const stateTone: Record<SignalState, Tone> = {
  high: "warning",
  normal: "success",
  na: "neutral",
};

const ROWS = [1, 2, 3, 4, 5, 6] as const;

/** Cell vs cohort vs line: the evidence behind the owner, and the table row that decided it. */
export function Triangulation({
  triangulation,
  basis,
  owner,
  ownerAggregatorId,
  confidence,
}: {
  triangulation: TriangulationData;
  basis: AttributionBasis;
  owner: SentinelOwner;
  ownerAggregatorId?: string;
  confidence: number;
}) {
  const t = useT("sentinel");
  const { locale } = useLocale();
  const num = (v: number, digits = 0) =>
    formatNumber(v, locale, {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
  const { cell, cohort, line } = triangulation;

  const cellText =
    cell.state === "na"
      ? t("triangulation.cellNa")
      : cell.value != null && cell.baseline != null
        ? t("triangulation.cellValue", {
            value: num(cell.value, 1),
            baseline: num(cell.baseline),
          })
        : undefined;
  const cohortText =
    cohort.value != null && cohort.baseline != null
      ? t("triangulation.cohortValue", {
          rate: formatRate(cohort.value, locale),
          baseline: formatRate(cohort.baseline, locale),
          n: num(cohort.n ?? 0),
        })
      : undefined;
  const lineText =
    line.n != null
      ? t("triangulation.lineValue", {
          isolated: num(line.isolated ?? 0),
          n: num(line.n),
        })
      : undefined;

  return (
    <section
      aria-labelledby="sentinel-triangulation"
      className="rounded-lg border border-line bg-surface p-5 shadow-e1"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="sentinel-triangulation" className="text-md font-semibold">
          {t("triangulation.title")}
        </h3>
        <AiTag confidence={confidence} />
      </div>
      <p className="mt-1 text-sm text-fg-muted">{t("triangulation.intro")}</p>

      <div className="mt-4 grid grid-cols-3 gap-3">
        <SignalCard
          label={t("triangulation.cell")}
          source={t("triangulation.cellSource")}
          signal={cell}
          text={cellText}
          decided={basis === "cell"}
        />
        <SignalCard
          label={t("triangulation.cohort")}
          signal={cohort}
          text={cohortText}
          extra={
            cohort.z != null
              ? t("triangulation.cohortZ", { z: num(cohort.z, 1) })
              : undefined
          }
          decided={basis === "cohort"}
        />
        <SignalCard
          label={t("triangulation.line")}
          signal={line}
          text={lineText}
          extra={
            triangulation.apnReject ? t("triangulation.apnReject") : undefined
          }
          decided={basis === "line" || basis === "config"}
        />
      </div>

      <div
        role="group"
        aria-label={t("triangulation.verdictLabel")}
        className="mt-4 flex flex-wrap items-center gap-2 rounded-md bg-sunk px-3 py-2 text-sm"
      >
        <Chip tone="ink" className="tabular font-semibold">
          {t("triangulation.fired", { row: triangulation.row })}
        </Chip>
        <span className="text-fg-muted">
          {triangulation.row === 2 && cell.state === "na"
            ? t("triangulation.row2NoCell")
            : t(`triangulation.row.${triangulation.row}`)}
        </span>
        <ArrowRight
          aria-hidden="true"
          className="size-4 text-fg-subtle rtl:rotate-180"
        />
        <SentinelOwnerChip
          owner={owner}
          aggregatorId={ownerAggregatorId}
          size="md"
        />
      </div>

      <details className="group mt-3 text-sm">
        <summary className="cursor-pointer text-fg-muted select-none hover:text-fg">
          {t("triangulation.table")}
        </summary>
        <ol className="mt-2 space-y-1">
          {ROWS.map((row) => (
            <li
              key={row}
              aria-current={row === triangulation.row ? "true" : undefined}
              className={cn(
                "flex gap-2 rounded-sm px-2 py-1 text-fg-muted",
                row === triangulation.row &&
                  "bg-accent-soft font-medium text-fg",
              )}
            >
              <span className="tabular w-4 shrink-0 text-fg-subtle">{row}</span>
              {t(`triangulation.row.${row}`)}
            </li>
          ))}
        </ol>
      </details>
    </section>
  );
}

function SignalCard({
  label,
  source,
  signal,
  text,
  extra,
  decided,
}: {
  label: string;
  /** Where the signal comes from, when it isn't Soob's own events. */
  source?: string;
  signal: Signal;
  text?: string;
  extra?: string;
  decided: boolean;
}) {
  const t = useT("sentinel");
  return (
    <div
      role="group"
      aria-label={source ? `${label} · ${source.toLowerCase()}` : label}
      data-decided={decided || undefined}
      className={cn(
        "flex flex-col gap-2 rounded-md border p-3",
        decided ? "border-warning-line bg-warning-soft" : "border-line",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold">{label}</span>
        <Chip tone={stateTone[signal.state]} dot>
          {t(`triangulation.state.${signal.state}`)}
        </Chip>
      </div>
      {source && <p className="-mt-1 text-xs text-fg-subtle">{source}</p>}
      {text && <p className="tabular text-sm text-fg-muted">{text}</p>}
      {extra && <p className="tabular text-xs text-fg-subtle">{extra}</p>}
    </div>
  );
}
