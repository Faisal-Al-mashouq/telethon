"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { McpActivity, Locale } from "@/data/types";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { TIME_ZONE, intlLocale } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { StatePanel } from "@/components/ui/StatePanel";

/** Rows rendered per step: a long-running agent logs thousands of calls. */
const PAGE = 50;

const secondFormats = new Map<Locale, Intl.DateTimeFormat>();

function formatClockSeconds(at: number, locale: Locale) {
  let f = secondFormats.get(locale);
  if (!f) {
    f = new Intl.DateTimeFormat(intlLocale[locale], {
      timeZone: TIME_ZONE,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    secondFormats.set(locale, f);
  }
  return f.format(at);
}

/**
 * MCP traffic between CaseRelay and the agent, newest first. Arrows point from CaseRelay (start)
 * to the agent (end) for pushes, and back for calls, so they mirror with the page in Arabic.
 */
export function McpActivityLog({ activity }: { activity: McpActivity[] }) {
  const t = useT("aggregator");
  const l = useL();
  const { locale } = useLocale();
  const [limit, setLimit] = useState(PAGE);
  const shown = activity.slice(0, limit);
  const more = Math.min(PAGE, activity.length - shown.length);

  return (
    <section
      aria-labelledby="mcp-log-heading"
      className="flex min-h-0 flex-col rounded-lg border border-line bg-surface shadow-e1"
    >
      <div className="flex items-center gap-3 border-b border-line px-5 py-3">
        <h2 id="mcp-log-heading" className="text-md font-semibold">
          {t("mcp.log")}
        </h2>
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-success-fg">
          <span aria-hidden="true" className="size-2 rounded-full bg-success" />
          {t("mcp.live")}
        </span>
        <span className="ms-auto inline-flex items-center gap-3 text-xs text-fg-muted">
          <span className="inline-flex items-center gap-1">
            <ArrowRight
              aria-hidden="true"
              className="size-3.5 rtl:-scale-x-100"
            />
            {t("mcp.out")}
          </span>
          <span className="inline-flex items-center gap-1">
            <ArrowLeft
              aria-hidden="true"
              className="size-3.5 rtl:-scale-x-100"
            />
            {t("mcp.in")}
          </span>
        </span>
      </div>
      {activity.length === 0 ? (
        <StatePanel
          kind="empty"
          title={t("mcp.logEmptyTitle")}
          body={t("mcp.logEmptyBody")}
        />
      ) : (
        <>
          <ol
            aria-label={t("mcp.logLabel")}
            className="divide-y divide-line overflow-y-auto"
          >
            {shown.map((a) => {
              const Arrow = a.direction === "out" ? ArrowRight : ArrowLeft;
              return (
                <li
                  key={a.id}
                  data-direction={a.direction}
                  className="grid grid-cols-[4.5rem_1.25rem_9.5rem_minmax(0,1fr)_auto] items-center gap-x-3 px-5 py-2 text-sm"
                >
                  <time
                    className="tabular text-xs text-fg-subtle"
                    dateTime={new Date(a.at).toISOString()}
                  >
                    {formatClockSeconds(a.at, locale)}
                  </time>
                  <span
                    className={cn(
                      "grid size-5 place-items-center rounded-sm",
                      a.direction === "out"
                        ? "bg-accent-soft text-accent-fg"
                        : "bg-agg-soft text-agg-fg",
                    )}
                  >
                    <Arrow
                      aria-hidden="true"
                      className="size-3.5 rtl:-scale-x-100"
                    />
                    <span className="sr-only">
                      {a.direction === "out" ? t("mcp.out") : t("mcp.in")}
                    </span>
                  </span>
                  <code
                    dir="ltr"
                    className="truncate text-start font-mono text-xs font-medium text-fg"
                  >
                    {a.tool}
                  </code>
                  <span
                    title={l(a.summary)}
                    className="min-w-0 truncate text-fg-muted"
                  >
                    {l(a.summary)}
                  </span>
                  {a.aggregatorCaseId ? (
                    <Link
                      href={`/${locale}/nova/cases/${a.aggregatorCaseId}`}
                      dir="ltr"
                      className="rounded-sm font-mono text-xs text-accent-fg hover:underline"
                    >
                      {a.aggregatorCaseId}
                    </Link>
                  ) : (
                    <span />
                  )}
                </li>
              );
            })}
          </ol>
          {more > 0 && (
            <div className="border-t border-line px-5 py-2.5">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setLimit((n) => n + PAGE)}
              >
                {t("mcp.showMore", { count: more })}
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
