"use client";

import { useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";
import type { Connection } from "./useSentinel";

/**
 * "Live · 21.0 events/s": whether Sentinel's stream is flowing, and how fast, beside a
 * "Synthetic replay" chip, because the events are generated, not a real operator's.
 */
export function LiveBadge({
  connection,
  eventsPerSecond,
  subscribers,
}: {
  connection: Connection;
  eventsPerSecond?: number;
  subscribers?: number;
}) {
  const t = useT("sentinel");
  const { locale } = useLocale();
  if (connection === "disabled") return null;
  const live = connection === "live";
  return (
    <div className="flex items-center gap-3 text-sm">
      <span
        title={t("live.syntheticTitle")}
        className="inline-flex h-7 items-center rounded-full border border-line bg-sunk px-3 font-medium text-fg-muted"
      >
        {t("live.synthetic")}
      </span>
      {live && subscribers != null && (
        <span className="tabular text-fg-muted">
          {t("live.watching", { count: subscribers })}
        </span>
      )}
      <span
        data-connection={connection}
        className={cn(
          "inline-flex h-7 items-center gap-2 rounded-full border px-3 font-medium",
          live
            ? "border-success-line bg-success-soft text-success-fg"
            : connection === "reconnecting"
              ? "border-warning-line bg-warning-soft text-warning-fg"
              : "border-line bg-sunk text-fg-muted",
        )}
      >
        <span aria-hidden="true" className="relative flex size-2">
          {live && (
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-60 motion-reduce:hidden" />
          )}
          <span
            className={cn(
              "relative inline-flex size-2 rounded-full",
              live
                ? "bg-success"
                : connection === "reconnecting"
                  ? "bg-warning"
                  : "bg-fg-subtle",
            )}
          />
        </span>
        <span className="tabular">
          {live
            ? t("live.label", {
                // One fixed decimal, so the pill doesn't change width as the rate moves.
                rate: formatNumber(eventsPerSecond ?? 0, locale, {
                  minimumFractionDigits: 1,
                  maximumFractionDigits: 1,
                }),
              })
            : t(
                connection === "reconnecting"
                  ? "live.reconnecting"
                  : "live.connecting",
              )}
        </span>
      </span>
    </div>
  );
}
