"use client";

import { CircleAlert, CircleCheck, Clock, type LucideIcon } from "lucide-react";
import { useId } from "react";
import { useLocale, useT } from "@/i18n/I18nProvider";
import { formatNumber } from "@/lib/format";
import { slaBands, type SlaBand, type SlaLane } from "./select";

/*
  The status tokens, stepped for marks. In dark mode the stock success and warning sit too far
  apart in lightness for a chart, so each steps down in OKLCH until the three pass the dataviz
  validator on the dark surface (band, chroma, CVD, contrast). Light mode uses them as they are.
*/
const bandColor: Record<SlaBand, string> = {
  onTrack:
    "light-dark(var(--color-success), color-mix(in oklch, var(--color-success) 90%, black))",
  atRisk:
    "light-dark(var(--color-warning), color-mix(in oklch, var(--color-warning) 87.6%, black))",
  past: "var(--color-danger)",
};

const bandIcon: Record<SlaBand, LucideIcon> = {
  onTrack: CircleCheck,
  atRisk: Clock,
  past: CircleAlert,
};

/**
 * Open work with an SLA clock, one thin segmented bar per lane. State colours carry the bands,
 * always beside an icon and a label in the legend, and the counts sit in each bar's summary.
 */
export function SlaHealth({ lanes }: { lanes: SlaLane[] }) {
  const t = useT("overview");
  const { locale } = useLocale();
  const headingId = useId();
  const n = (v: number) => formatNumber(v, locale);
  const anyOpen = lanes.some((l) => l.total > 0);

  return (
    <section
      aria-labelledby={headingId}
      className="space-y-3 rounded-xl border border-line bg-surface px-4 pt-3.5 pb-4 shadow-e1"
    >
      <header className="space-y-1">
        <h2 id={headingId} className="text-sm font-semibold">
          {t("sla.heading")}
        </h2>
        <p className="text-xs text-fg-subtle">{t("sla.note")}</p>
      </header>

      {!anyOpen ? (
        <p className="pb-2 text-sm text-fg-muted">{t("sla.empty")}</p>
      ) : (
        <>
          <div className="space-y-3">
            {lanes.map((lane) => {
              const name = t(`sla.${lane.lane}`);
              return (
                <div
                  key={lane.lane}
                  data-lane={lane.lane}
                  className="space-y-1.5"
                >
                  <div className="flex items-baseline justify-between gap-4 text-sm">
                    <span className="text-fg-muted">{name}</span>
                    <span className="tabular text-fg">{n(lane.total)}</span>
                  </div>
                  {lane.total === 0 ? (
                    <div
                      aria-hidden="true"
                      className="h-2 rounded-full bg-sunk"
                    />
                  ) : (
                    <div
                      role="img"
                      aria-label={t("sla.laneSummary", {
                        lane: name,
                        onTrack: n(lane.counts.onTrack),
                        atRisk: n(lane.counts.atRisk),
                        past: n(lane.counts.past),
                      })}
                      className="flex h-2 gap-0.5"
                    >
                      {slaBands
                        .filter((band) => lane.counts[band] > 0)
                        .map((band) => (
                          <span
                            key={band}
                            data-band={band}
                            title={t("sla.band", {
                              band: t(`sla.bands.${band}`),
                              count: n(lane.counts[band]),
                            })}
                            className="h-full rounded-full"
                            style={{
                              flexGrow: lane.counts[band],
                              flexBasis: 0,
                              background: bandColor[band],
                            }}
                          />
                        ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <ul
            aria-label={t("sla.heading")}
            className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-muted"
          >
            {slaBands.map((band) => {
              const Icon = bandIcon[band];
              return (
                <li key={band} className="inline-flex items-center gap-1.5">
                  <Icon
                    aria-hidden="true"
                    className="size-3.5"
                    style={{ color: bandColor[band] }}
                  />
                  {t(`sla.bands.${band}`)}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
