"use client";

import { useLocale, useT } from "@/i18n/I18nProvider";
import { formatNumber, intlLocale } from "@/lib/format";

const W = 88;
const H = 28;
const PAD = 4;

/**
 * A stage's last seven days: six seeded days as a dashed line in the quiet ink, then a solid
 * step into today's live figure as a dot, in the accent only on the reviewer's own stage, so the
 * line itself shows where the sample ends. Time runs left to right in both
 * languages, like every time axis in the app. Its label says the past is sample.
 */
export function TileTrend({
  points,
  accent = false,
}: {
  points: number[];
  accent?: boolean;
}) {
  const t = useT("overview");
  const { locale } = useLocale();
  const max = Math.max(...points, 1);
  const x = (i: number) => PAD + (i / (points.length - 1)) * (W - PAD * 2);
  const y = (v: number) => H - PAD - (v / max) * (H - PAD * 2);
  const last = points.length - 1;
  const list = new Intl.ListFormat(intlLocale[locale], {
    type: "unit",
    style: "short",
  });
  const label = t("trend.label", {
    values: list.format(
      points.slice(0, last).map((v) => formatNumber(v, locale)),
    ),
    today: formatNumber(points[last], locale),
  });

  return (
    <svg
      role="img"
      aria-label={label}
      width={W}
      height={H}
      viewBox={`0 0 ${W} ${H}`}
      direction="ltr"
      className="block shrink-0 overflow-visible"
    >
      <title>{label}</title>
      <polyline
        data-sample=""
        points={points
          .slice(0, last)
          .map((v, i) => `${x(i)},${y(v)}`)
          .join(" ")}
        fill="none"
        stroke="var(--color-fg-subtle)"
        strokeOpacity={0.75}
        strokeWidth={1.5}
        strokeDasharray="2 3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <line
        data-live=""
        x1={x(last - 1)}
        y1={y(points[last - 1])}
        x2={x(last)}
        y2={y(points[last])}
        stroke="var(--color-fg-muted)"
        strokeWidth={1.75}
        strokeLinecap="round"
      />
      <circle
        data-today=""
        cx={x(last)}
        cy={y(points[last])}
        r={3.5}
        fill={accent ? "var(--color-accent)" : "var(--color-fg-muted)"}
        stroke="var(--color-surface)"
        strokeWidth={2}
      />
    </svg>
  );
}
