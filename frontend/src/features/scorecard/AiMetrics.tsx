"use client";

import { useId } from "react";
import { AiTag } from "@/components/domain/AiTag";
import { useLocale, useT } from "@/i18n/I18nProvider";
import { formatPercent, percentPoints } from "@/lib/format";
import { MIN_SAMPLES, reliableRate } from "./select";

/** How well the AI layers do overall: L0 containment and L1 accuracy. */
export function AiMetrics({
  l0Containment,
  l0Conversations,
  l1Accuracy,
  l1Verdicts,
}: {
  l0Containment: number;
  l0Conversations: number;
  l1Accuracy: number;
  l1Verdicts: number;
}) {
  const t = useT("scorecard");
  return (
    <section aria-labelledby="ai-heading" className="space-y-3">
      <h2 id="ai-heading" className="text-md font-semibold">
        {t("ai.heading")}
      </h2>
      <div className="grid grid-cols-2 gap-4">
        <MetricCard
          name={t("ai.l0.name")}
          meaning={t("ai.l0.meaning")}
          sample={t("ai.l0.sample", { count: l0Conversations })}
          rate={reliableRate(l0Containment, l0Conversations)}
        />
        <MetricCard
          name={t("ai.l1.name")}
          meaning={t("ai.l1.meaning")}
          sample={t("ai.l1.sample", { count: l1Verdicts })}
          rate={reliableRate(l1Accuracy, l1Verdicts)}
        />
      </div>
    </section>
  );
}

function MetricCard({
  name,
  meaning,
  sample,
  rate,
}: {
  name: string;
  meaning: string;
  sample: string;
  rate: number | null;
}) {
  const t = useT("scorecard");
  const { locale } = useLocale();
  const id = useId();
  const pct = rate === null ? null : formatPercent(rate, locale);

  return (
    <section
      aria-labelledby={id}
      className="rounded-lg border border-line bg-surface p-5 shadow-e1"
    >
      <div className="flex items-center gap-2">
        <h3 id={id} className="text-base font-semibold text-fg">
          {name}
        </h3>
        <AiTag />
      </div>

      {pct === null ? (
        <div className="mt-3 space-y-1">
          <p className="text-xl font-semibold text-fg-muted">
            {t("notEnough")}
          </p>
          <p className="text-sm text-fg-muted">
            {t("ai.notEnoughBody", { count: MIN_SAMPLES })}
          </p>
        </div>
      ) : (
        <>
          <p className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-semibold text-fg">{pct}</span>
            <span className="tabular text-sm text-fg-muted">{sample}</span>
          </p>
          <div
            role="meter"
            aria-label={name}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percentPoints(rate!)}
            aria-valuetext={pct}
            className="relative mt-3 h-1.5 overflow-hidden rounded-full bg-accent-soft"
          >
            <div
              className="absolute inset-y-0 start-0 rounded-full bg-accent"
              style={{ width: `${rate! * 100}%` }}
            />
          </div>
        </>
      )}

      <p className="mt-3 text-sm text-pretty text-fg-muted">{meaning}</p>
    </section>
  );
}
