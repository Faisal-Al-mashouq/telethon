"use client";

import { ShieldCheck } from "lucide-react";
import { useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";
import { formatEps } from "../format";
import type { SentinelView } from "../stagedSentinel";
import { BigNumber } from "./BigNumber";
import { Eyebrow, Figure, LiveRegion, SideRegion } from "./StagePanel";

const markTone = {
  violation: "bg-danger",
  fix: "bg-success",
  change: "bg-warning",
} as const;

/** Frame 0: all clear, the live event ticker, and the scale Sentinel watches. */
export function TitleStep({
  sentinel,
  reveal,
  motion,
}: {
  sentinel: SentinelView;
  reveal: number;
  motion: boolean;
}) {
  const t = useT("demo");
  const { locale } = useLocale();
  return (
    <>
      <LiveRegion>
        <div className="flex items-center gap-8">
          <span
            aria-hidden
            className={cn(
              "grid size-36 shrink-0 place-items-center rounded-full bg-success-soft text-success-fg",
              motion && "animate-pulse [animation-duration:3s]",
            )}
          >
            <ShieldCheck className="size-20" strokeWidth={1.75} />
          </span>
          <div className="flex flex-col gap-3">
            <h2 className="text-[96px] leading-none font-semibold text-success-fg">
              {t("steps.watching.allClear")}
            </h2>
            <p className="max-w-[880px] text-[30px] leading-snug text-fg-muted">
              {t("steps.watching.allClearBody")}
            </p>
          </div>
        </div>
        <section className="flex min-h-0 flex-col gap-4">
          <Eyebrow>{t("steps.watching.ticker")}</Eyebrow>
          <ol
            aria-label={t("steps.watching.ticker")}
            className="flex flex-col divide-y divide-line overflow-hidden rounded-[24px] bg-surface px-8 shadow-e1"
          >
            {sentinel.ticker.map((line) => (
              <li
                key={line.id}
                className="flex h-[52px] animate-enter items-center gap-5 [--enter-rise:4px]"
              >
                <span
                  aria-hidden
                  className={cn(
                    "size-3 shrink-0 rounded-full",
                    line.mark ? markTone[line.mark] : "bg-line-strong",
                  )}
                />
                <bdi
                  dir="ltr"
                  className="w-[400px] shrink-0 truncate font-mono text-[24px] text-fg"
                >
                  {line.type}
                </bdi>
                <bdi dir="ltr" className="truncate text-[24px] text-fg-muted">
                  {line.label}
                </bdi>
              </li>
            ))}
          </ol>
        </section>
      </LiveRegion>
      <SideRegion>
        <Figure
          tone="accent"
          value={
            <BigNumber
              value={sentinel.subscribers}
              format={(n) => formatNumber(n, locale)}
              reveal={reveal}
              motion={motion}
            />
          }
          label={t("steps.watching.lines")}
        />
        <Figure
          size="md"
          value={formatEps(sentinel.eventsPerSecond, locale)}
          label={t("steps.watching.eps")}
        />
      </SideRegion>
    </>
  );
}
