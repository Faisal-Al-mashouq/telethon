"use client";

import { useLocale, useT } from "@/i18n/I18nProvider";
import { formatNumber, intlLocale } from "@/lib/format";

const W = 88;
const H = 28;
const PAD = 4;

/**
 * A stat tile's last seven days: the past in the quiet ink, today as an accent dot. Time runs
 * left to right in both languages, like every time axis in the app.
 */
export function TileTrend({ points }: { points: number[] }) {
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
        points={points.map((v, i) => `${x(i)},${y(v)}`).join(" ")}
        fill="none"
        stroke="var(--color-fg-subtle)"
        strokeOpacity={0.55}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        data-today=""
        cx={x(last)}
        cy={y(points[last])}
        r={4}
        fill="var(--color-accent)"
        stroke="var(--color-surface)"
        strokeWidth={2}
      />
    </svg>
  );
}
