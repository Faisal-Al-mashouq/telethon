"use client";

import { useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { formatNumber, formatPercent } from "@/lib/format";
import { useChangedWhileWatching } from "@/lib/useChangedWhileWatching";
import { formatLatency, formatSar } from "./format";
import type {
  SentinelAssumptions,
  SentinelCounters,
  SentinelMetrics,
} from "./types";

interface Tile {
  key: "latency" | "affected" | "contacts" | "tickets" | "avoided" | "value";
  value: string;
  hint: string;
  /** Zero contacts while customers were affected: the number the demo is about. */
  good?: boolean;
}

/** The six headline numbers (DESIGN.md §7.3) and the two rates under them. */
export function CounterTiles({
  metrics,
  counters,
  assumptions,
}: {
  metrics: SentinelMetrics;
  counters: SentinelCounters;
  assumptions: SentinelAssumptions;
}) {
  const t = useT("sentinel");
  const { locale } = useLocale();
  const n = (v: number) => formatNumber(v, locale);
  const affected = metrics.affectedCustomers > 0;
  const tiles: Tile[] = [
    {
      key: "latency",
      value:
        metrics.detectionP50Ms == null
          ? t("tiles.none")
          : formatLatency(metrics.detectionP50Ms, locale),
      hint: t("tiles.latency.hint"),
    },
    {
      key: "affected",
      value: n(metrics.affectedCustomers),
      hint: t("tiles.affected.hint"),
    },
    {
      key: "contacts",
      value: n(counters.inboundContacts),
      hint: t("tiles.contacts.hint"),
      good: affected && counters.inboundContacts === 0,
    },
    {
      key: "tickets",
      value: n(counters.ticketsOpened),
      hint: t("tiles.tickets.hint"),
      good: affected && counters.ticketsOpened === 0,
    },
    {
      key: "avoided",
      value: n(metrics.contactsDeflected),
      hint: t("tiles.avoided.hint"),
    },
    {
      key: "value",
      value: formatSar(metrics.preventedValueSar, locale),
      hint: t("tiles.value.hint", { cost: assumptions.costPerContactSar }),
    },
  ];
  const rates = [
    metrics.autoFixRate != null &&
      t("tiles.footer.autoFix", {
        rate: formatPercent(metrics.autoFixRate, locale),
      }),
    metrics.falsePositiveRate != null &&
      t("tiles.footer.falsePositives", {
        rate: formatPercent(metrics.falsePositiveRate, locale),
      }),
  ].filter(Boolean);

  return (
    <section aria-label={t("tiles.label")} className="space-y-2">
      <p className="text-xs font-semibold text-fg-muted uppercase ltr:tracking-wide">
        {t("tiles.eyebrow")}
      </p>
      <dl className="grid grid-cols-6 gap-3">
        {tiles.map((tile) => (
          <TileView
            key={tile.key}
            tile={tile}
            label={t(`tiles.${tile.key}.label`)}
          />
        ))}
      </dl>
      {rates.length > 0 && (
        <p className="tabular text-xs text-fg-subtle">{rates.join(" · ")}</p>
      )}
    </section>
  );
}

function TileView({ tile, label }: { tile: Tile; label: string }) {
  const changed = useChangedWhileWatching(tile.value, tile.key);
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-lg border border-line bg-surface px-4 pt-3 pb-3 shadow-e1">
      <dt className="truncate text-sm text-fg-muted">{label}</dt>
      <dd
        key={changed ? tile.value : "still"}
        className={cn(
          "tabular text-[1.625rem] leading-8 font-semibold tracking-tight",
          tile.good ? "text-success-fg" : "text-fg",
          changed && "animate-tick",
        )}
      >
        {tile.value}
      </dd>
      <dd className="text-xs text-fg-subtle">{tile.hint}</dd>
    </div>
  );
}
