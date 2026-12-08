"use client";

import { useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import type { Connection } from "./useSentinel";

/** "Live · 21 events/s": whether Sentinel's stream is flowing, and how fast. */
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
  if (connection === "disabled") return null;
  const live = connection === "live";
  return (
    <div className="flex items-center gap-3 text-sm">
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
            ? t("live.label", { rate: eventsPerSecond ?? 0 })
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
