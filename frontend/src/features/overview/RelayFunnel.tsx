"use client";

import { useId } from "react";
import { AiTag } from "@/components/domain/AiTag";
import { useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";
import type { RelayStage } from "./select";

/**
 * How far the last day's conversations got down the relay. One series in one hue: every bar is
 * a share of L0's conversations, and each level is named in text beside it. L2, the reviewer,
 * wears the accent on its level badge so "you are here" reads at a glance.
 */
export function RelayFunnel({
  stages,
}: {
  stages: { stage: RelayStage; count: number }[];
}) {
  const t = useT("overview");
  const { locale } = useLocale();
  const headingId = useId();
  const count = Object.fromEntries(stages.map((s) => [s.stage, s.count]));
  const top = count.l0 ?? 0;
  const resolved = Math.max(top - (count.l1 ?? 0), 0);
  const n = (v: number) => formatNumber(v, locale);

  return (
    <section
      aria-labelledby={headingId}
      className="space-y-3 rounded-xl border border-line px-4 pt-3.5 pb-4"
    >
      <header className="space-y-1">
        <h2 id={headingId} className="text-sm font-semibold">
          {t("relay.heading")}
        </h2>
        <p className="flex items-center gap-1.5 text-xs text-fg-subtle">
          <AiTag />
          {t("relay.note")}
        </p>
      </header>

      <div
        role="img"
        aria-label={t("relay.summary", {
          l0: n(count.l0 ?? 0),
          l1: n(count.l1 ?? 0),
          l2: n(count.l2 ?? 0),
          owner: n(count.owner ?? 0),
        })}
        className="space-y-2.5"
      >
        {stages.map(({ stage, count: value }) => {
          const name = t(`relay.stages.${stage}`);
          return (
            <div
              key={stage}
              data-stage={stage}
              title={`${name}: ${n(value)}`}
              className="grid grid-cols-[3.75rem_9.5rem_minmax(0,1fr)_2rem] items-center gap-x-3"
            >
              <span
                className={cn(
                  "justify-self-start rounded-[5px] px-1.5 text-[11px] leading-5 font-semibold",
                  stage === "l2"
                    ? "bg-accent-soft text-accent-fg"
                    : "bg-sunk text-fg-muted",
                )}
              >
                {t(`relay.levels.${stage}`)}
              </span>
              <span className="truncate text-sm text-fg-muted">{name}</span>
              <span className="flex h-2 rounded-full bg-sunk">
                <span
                  data-bar=""
                  className="h-full rounded-full bg-accent"
                  style={{ width: `${top ? (value / top) * 100 : 0}%` }}
                />
              </span>
              <span className="tabular text-end text-sm text-fg">
                {n(value)}
              </span>
            </div>
          );
        })}
      </div>

      {resolved > 0 && (
        <p className="text-xs text-fg-subtle">
          {t("relay.resolved", { count: resolved })}
        </p>
      )}
    </section>
  );
}
