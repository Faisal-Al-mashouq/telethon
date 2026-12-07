"use client";

import Link from "next/link";
import { useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";
import type { TileKey } from "@/data/overviewHistory";
import type { OverviewStats } from "./select";
import { TileTrend } from "./TileTrend";

interface Tile {
  key: TileKey;
  label: string;
  value: number;
  hint: string;
  href: string;
  alert?: boolean;
}

/** The four headline numbers, each a way into the screen that holds those cases. */
export function StatTiles({
  stats,
  trends,
}: {
  stats: OverviewStats;
  /** Each tile's last seven days, ending on the number it shows. */
  trends?: Record<TileKey, number[]>;
}) {
  const t = useT("overview");
  const { locale } = useLocale();
  const tiles: Tile[] = [
    {
      key: "review",
      label: t("stats.review"),
      value: stats.review,
      hint: stats.overdue
        ? t("stats.overdue", { count: stats.overdue })
        : t("stats.onTime"),
      href: `/${locale}/console`,
      alert: stats.overdue > 0,
    },
    {
      key: "investigating",
      label: t("stats.investigating"),
      value: stats.investigating,
      hint: t("stats.investigatingHint"),
      href: `/${locale}/console`,
    },
    {
      key: "withOwner",
      label: t("stats.withOwner"),
      value: stats.withOwner,
      hint: stats.ownerOverdue
        ? t("stats.ownerOverdue", { count: stats.ownerOverdue })
        : t("stats.ownerWaiting"),
      href: `/${locale}/incidents`,
      alert: stats.ownerOverdue > 0,
    },
    {
      key: "fixed",
      label: t("stats.fixed"),
      value: stats.fixed24h,
      hint: t("stats.fixedHint"),
      href: `/${locale}/scorecard`,
    },
  ];

  return (
    <ul aria-label={t("stats.label")} className="grid grid-cols-4 gap-3">
      {tiles.map((tile) => (
        <li key={tile.key}>
          <Link
            href={tile.href}
            className="flex h-full flex-col gap-1 rounded-xl border border-line px-4 pt-3.5 pb-3 transition-colors hover:bg-sunk"
          >
            <span className="text-sm text-fg-muted">{tile.label}</span>
            <span className="flex items-end justify-between gap-3">
              <span className="text-[1.75rem] leading-9 font-semibold tracking-tight text-fg">
                {formatNumber(tile.value, locale)}
              </span>
              {trends && <TileTrend points={trends[tile.key]} />}
            </span>
            <span
              className={cn(
                "inline-flex items-center gap-1.5 text-xs",
                tile.alert ? "text-danger-fg" : "text-fg-subtle",
              )}
            >
              {tile.alert && (
                <span
                  aria-hidden="true"
                  className="size-1.5 rounded-full bg-danger"
                />
              )}
              {tile.hint}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
