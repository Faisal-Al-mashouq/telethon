"use client";

import type { TraceSpan } from "@/data/types";
import { useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";

const sideBar = {
  soob: "bg-accent/70",
  aggregator: "bg-agg/70",
};

/**
 * A request trace as a waterfall. Span names are code, so the chart reads left-to-right in both
 * languages; the failing span is the one row in red.
 */
export function TraceWaterfall({ spans }: { spans: TraceSpan[] }) {
  const t = useT("console");
  const total = Math.max(...spans.map((s) => s.startMs + s.durationMs), 1);
  const ticks = [0, total / 2, total];
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-4 text-xs text-fg-muted">
        <Legend className="bg-accent/70" label={t("evidence.sides.soob")} />
        <Legend className="bg-agg/70" label={t("evidence.sides.aggregator")} />
        <Legend className="bg-danger" label={t("evidence.failing")} />
      </div>
      <div dir="ltr" className="rounded-md border border-line">
        <div
          aria-hidden="true"
          className="grid grid-cols-[13rem_minmax(0,1fr)_4.5rem] border-b border-line bg-sunk px-3 py-1 text-xs text-fg-subtle"
        >
          <span>{t("evidence.colSpan")}</span>
          <span className="relative h-4">
            {ticks.map((ms, i) => (
              <span
                key={ms}
                className="absolute top-0"
                style={{
                  left: `${(ms / total) * 100}%`,
                  transform:
                    i === 0
                      ? undefined
                      : i === ticks.length - 1
                        ? "translateX(-100%)"
                        : "translateX(-50%)",
                }}
              >
                <span className="font-mono">{Math.round(ms)}ms</span>
              </span>
            ))}
          </span>
          <span className="text-end">{t("evidence.colDuration")}</span>
        </div>
        <ol
          dir="ltr"
          aria-label={t("evidence.waterfallLabel", { count: spans.length })}
          className="divide-y divide-line"
        >
          {spans.map((span) => {
            const failing = span.status === "error";
            return (
              <li
                key={span.id}
                data-status={span.status}
                className={cn(
                  "grid grid-cols-[13rem_minmax(0,1fr)_4.5rem] items-center px-3 py-1.5",
                  failing && "bg-danger-soft",
                )}
              >
                <span
                  className="min-w-0"
                  style={{ paddingLeft: `${span.depth * 0.75}rem` }}
                >
                  <span
                    className={cn(
                      "block truncate font-mono text-xs",
                      failing ? "font-semibold text-danger-fg" : "text-fg",
                    )}
                    title={span.name}
                  >
                    {span.name}
                  </span>
                  <span
                    className={cn(
                      "block truncate text-[11px]",
                      failing ? "text-fg-muted" : "text-fg-subtle",
                    )}
                  >
                    {span.service}
                    <span className="sr-only">
                      {" "}
                      · {t(`evidence.sides.${span.side}`)}
                    </span>
                  </span>
                </span>
                <span className="relative h-3.5">
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute inset-y-0 rounded-[2px]",
                      failing ? "bg-danger" : sideBar[span.side],
                    )}
                    style={{
                      left: `${(span.startMs / total) * 100}%`,
                      width: `max(3px, ${(span.durationMs / total) * 100}%)`,
                    }}
                  />
                </span>
                <span
                  className={cn(
                    "tabular text-end font-mono text-xs",
                    failing ? "font-semibold text-danger-fg" : "text-fg-muted",
                  )}
                >
                  {span.durationMs}ms
                </span>
                {failing && (
                  <span className="col-span-3 mt-1 flex flex-wrap items-center gap-2 text-xs text-danger-fg">
                    <span className="rounded-sm bg-danger-solid px-1.5 py-px font-semibold text-white">
                      {t("evidence.failing")}
                    </span>
                    {span.note && (
                      <span className="font-mono text-danger-fg">
                        {span.note}
                      </span>
                    )}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        aria-hidden="true"
        className={cn("h-2 w-3 rounded-[2px]", className)}
      />
      {label}
    </span>
  );
}
