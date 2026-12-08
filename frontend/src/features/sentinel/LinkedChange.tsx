"use client";

import { Rocket, SlidersHorizontal } from "lucide-react";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { formatClock, formatDuration } from "@/lib/format";
import { SentinelOwnerChip } from "./SentinelOwnerChip";
import type { LinkedChange as Change } from "./types";

/** The deploy or config change that came just before the first failure (REL-01), if any. */
export function LinkedChange({ change }: { change?: Change }) {
  const t = useT("sentinel");
  const l = useL();
  const { locale } = useLocale();
  const Icon = change?.kind === "deploy" ? Rocket : SlidersHorizontal;

  return (
    <section
      aria-labelledby="sentinel-change"
      className="rounded-lg border border-line bg-surface p-5 shadow-e1"
    >
      <h3 id="sentinel-change" className="text-md font-semibold">
        {t("change.title")}
      </h3>
      {change ? (
        <div className="mt-3 space-y-3">
          <div className="flex items-start gap-3">
            <span className="grid size-8 shrink-0 place-items-center rounded-md bg-sunk text-fg-muted">
              <Icon aria-hidden="true" className="size-4" />
            </span>
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-medium text-fg-muted">
                {t(`change.kind.${change.kind}`)}
              </p>
              <p className="text-base text-fg">{l(change.summary)}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <SentinelOwnerChip
              owner={change.owner}
              aggregatorId={change.ownerAggregatorId}
            />
            <span className="tabular font-medium text-warning-fg">
              {t("change.lead", {
                time: formatDuration(change.leadMs, locale),
              })}
            </span>
          </div>
          <p className="flex flex-wrap gap-x-2 text-xs text-fg-subtle">
            <span dir="ltr" className="font-mono">
              {change.changeId}
            </span>
            <span aria-hidden="true">·</span>
            <time
              className="tabular"
              dateTime={new Date(change.at).toISOString()}
            >
              {formatClock(change.at, locale)}
            </time>
          </p>
        </div>
      ) : (
        <div className="mt-2 space-y-1">
          <p className="text-base text-fg">{t("change.none")}</p>
          <p className="text-sm text-fg-muted">{t("change.noneBody")}</p>
        </div>
      )}
    </section>
  );
}
