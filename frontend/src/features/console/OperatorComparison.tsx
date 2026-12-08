"use client";

import { aggregators } from "@/data/fixtures";
import type { PeerComparison } from "@/data/types";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";

/** How the failing step went at every aggregator over the same window, the owner first. */
export function OperatorComparison({
  peers,
  ownerId,
  className,
}: {
  peers: PeerComparison;
  ownerId?: string;
  className?: string;
}) {
  const t = useT("console");
  const l = useL();
  const { locale } = useLocale();
  const rows = [...peers.rows].sort(
    (a, b) =>
      Number(b.aggregatorId === ownerId) - Number(a.aggregatorId === ownerId),
  );
  return (
    <section
      aria-labelledby="peers-heading"
      className={cn(
        "space-y-3 rounded-xl border border-line bg-surface px-5 py-4 shadow-e1",
        className,
      )}
    >
      <div className="space-y-0.5">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 id="peers-heading" className="text-sm font-semibold">
            {t("peers.heading")}
          </h2>
          <p className="text-sm text-fg-muted">{l(peers.label)}</p>
        </div>
        <p className="text-xs text-fg-subtle">{t("peers.hint")}</p>
      </div>
      <ul className="space-y-2">
        {rows.map((row) => {
          const owner = row.aggregatorId === ownerId;
          const pct = row.total ? Math.round((row.ok / row.total) * 100) : 0;
          const name = aggregators[row.aggregatorId]?.name;
          return (
            <li
              key={row.aggregatorId}
              data-owner={owner || undefined}
              className="grid grid-cols-[9rem_minmax(0,1fr)_5.5rem] items-center gap-3 text-sm"
            >
              <span
                className={cn(
                  "truncate",
                  owner ? "font-semibold" : "text-fg-muted",
                )}
              >
                {name ? l(name) : row.aggregatorId}
              </span>
              <span
                aria-hidden="true"
                className="relative h-1.5 rounded-full bg-line"
              >
                <span
                  className={cn(
                    "absolute inset-y-0 start-0 rounded-full",
                    owner ? "bg-danger" : "bg-success",
                  )}
                  style={{ width: `${pct}%` }}
                />
              </span>
              <span
                className={cn(
                  "tabular text-end",
                  owner ? "font-semibold text-danger-fg" : "text-fg-muted",
                )}
              >
                {t("peers.count", {
                  ok: formatNumber(row.ok, locale),
                  total: formatNumber(row.total, locale),
                })}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
