"use client";

import { useState } from "react";
import { useLocale, useT } from "@/i18n/I18nProvider";
import type { MessageKey } from "@/i18n/messages";
import { cn } from "@/lib/cn";
import { formatClockSeconds } from "./format";
import type { SentinelEventLine, TickerMark } from "./types";

const markDot: Record<NonNullable<TickerMark>, string> = {
  violation: "bg-warning",
  fix: "bg-success",
  change: "bg-accent",
};

/** More new rows than this in one update and none of them fades in: a whole batch blinking is noise. */
const MAX_ANIMATED_ARRIVALS = 2;

/** Ids that weren't on screen the last time the list changed: only those rise in. */
function useArrivals(ids: string[]): ReadonlySet<string> {
  const key = ids.join(" ");
  const [seen, setSeen] = useState({ key, arrived: new Set<string>() });
  if (seen.key === key) return seen.arrived;
  const before = new Set(seen.key.split(" "));
  const fresh = ids.filter((id) => !before.has(id));
  const arrived = new Set(fresh.length <= MAX_ANIMATED_ARRIVALS ? fresh : []);
  setSeen({ key, arrived });
  return arrived;
}

/** The newest service events Sentinel watched, newest on top. Read on demand, never announced. */
export function EventTicker({ lines }: { lines: SentinelEventLine[] }) {
  const t = useT("sentinel");
  const { locale } = useLocale();
  const arrived = useArrivals(lines.map((l) => l.eventId));

  const typeLabel = (type: string) => {
    const key = `ticker.type.${type}` as MessageKey<"sentinel">;
    const label = t(key);
    return label === key ? type : label;
  };

  return (
    <section
      aria-labelledby="sentinel-ticker"
      className="rounded-lg border border-line bg-surface shadow-e1"
    >
      <h2
        id="sentinel-ticker"
        className="border-b border-line px-4 py-2.5 text-sm font-semibold"
      >
        {t("ticker.title")}
      </h2>
      {/* New rows push old ones down several times a second; a row must never be the page's scroll anchor. */}
      <div className="relative h-72 overflow-hidden [overflow-anchor:none]">
        {lines.length === 0 ? (
          <p className="px-4 py-3 text-sm text-fg-muted">{t("ticker.empty")}</p>
        ) : (
          <div role="log" aria-live="off" aria-label={t("ticker.label")}>
            <ol className="divide-y divide-line">
              {lines.map((line) => (
                <li
                  key={line.eventId}
                  data-mark={line.mark}
                  className={cn(
                    "grid grid-cols-[auto_1fr] items-baseline gap-x-2 px-4 py-1.5 text-xs",
                    line.mark === "violation" && "bg-warning-soft",
                    arrived.has(line.eventId) &&
                      "animate-enter motion-reduce:animate-none",
                  )}
                >
                  <time
                    dir="ltr"
                    dateTime={new Date(line.ts).toISOString()}
                    className="tabular font-mono text-fg-subtle"
                  >
                    {formatClockSeconds(line.ts, locale)}
                  </time>
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "size-1.5 shrink-0 rounded-full",
                        line.mark ? markDot[line.mark] : "bg-line-strong",
                      )}
                    />
                    <span className="truncate font-medium text-fg">
                      {typeLabel(line.type)}
                    </span>
                    {line.mark && (
                      <span className="sr-only">
                        {t(`ticker.mark.${line.mark}`)}
                      </span>
                    )}
                  </span>
                  <span className="col-start-2 flex min-w-0 gap-2 text-fg-muted">
                    {line.subscriberId && (
                      <span dir="ltr" className="shrink-0 font-mono">
                        {line.subscriberId.slice(0, 8)}
                      </span>
                    )}
                    {line.label && (
                      <bdi dir="ltr" className="line-clamp-2 break-words">
                        {line.label}
                      </bdi>
                    )}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-surface"
        />
      </div>
    </section>
  );
}
