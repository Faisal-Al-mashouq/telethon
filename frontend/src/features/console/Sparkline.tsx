"use client";

import type { MetricSeries } from "@/data/types";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { formatDuration } from "@/lib/format";

const W = 240;
const H = 56;
const PAD = 3;

/** One metric over the last minutes, with the spike shaded. Time runs left-to-right. */
export function Sparkline({ series }: { series: MetricSeries }) {
  const t = useT("console");
  const l = useL();
  const { locale } = useLocale();
  const { points, spikeFrom } = series;
  // "/min" sits on the number; a word unit ("jobs") needs a space.
  const unit = series.unit.startsWith("/") ? series.unit : ` ${series.unit}`;
  // Isolate "7/h" so it stays one left-to-right run inside Arabic text.
  const isolate = (v: number) => `\u2066${v}${unit}\u2069`;
  const peak = Math.max(...points);
  const max = Math.max(peak, 1);
  const x = (i: number) => (i / (points.length - 1)) * W;
  const y = (v: number) => H - PAD - (v / max) * (H - PAD * 2);
  const line = points.map((v, i) => `${x(i)},${y(v)}`).join(" ");
  const area = `0,${H} ${line} ${W},${H}`;

  let summary: string;
  let headline: string;
  let footnote: string;
  if (spikeFrom === undefined) {
    // A flat line is evidence too: the system around the customer is healthy.
    const typical = isolate(
      Math.round(points.reduce((a, b) => a + b, 0) / points.length),
    );
    summary = t("evidence.steadySummary", {
      label: l(series.label),
      value: typical,
    });
    headline = t("evidence.steadyAround", { value: typical });
    footnote = t("evidence.steady");
  } else {
    const spikeAgo = formatDuration(
      (points.length - spikeFrom) * 60_000,
      locale,
    );
    summary = t("evidence.metricSummary", {
      label: l(series.label),
      peak: isolate(peak),
      time: spikeAgo,
    });
    headline = t("evidence.peak", { peak: isolate(peak) });
    footnote = t("evidence.spikeFrom", { time: spikeAgo });
  }
  const spiking = spikeFrom !== undefined;

  return (
    <figure className="space-y-1.5">
      <figcaption className="flex items-baseline justify-between gap-2 text-sm">
        <span className="text-fg-muted">{l(series.label)}</span>
        <span
          className={
            spiking
              ? "tabular shrink-0 font-semibold text-danger-fg"
              : "tabular shrink-0 font-medium text-fg-muted"
          }
        >
          {headline}
        </span>
      </figcaption>
      <svg
        role="img"
        aria-label={summary}
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="block h-14 w-full overflow-visible"
        direction="ltr"
      >
        {spiking && (
          <>
            <rect
              x={x(spikeFrom)}
              y={0}
              width={W - x(spikeFrom)}
              height={H}
              className="fill-danger-soft"
            />
            <line
              x1={x(spikeFrom)}
              x2={x(spikeFrom)}
              y1={0}
              y2={H}
              className="stroke-danger-line"
              strokeDasharray="2 2"
              vectorEffect="non-scaling-stroke"
            />
          </>
        )}
        <polygon points={area} className="fill-fg/5" />
        <polyline
          points={line}
          fill="none"
          className="stroke-fg-muted"
          strokeWidth={1.5}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <p className="text-xs text-fg-subtle">{footnote}</p>
    </figure>
  );
}
