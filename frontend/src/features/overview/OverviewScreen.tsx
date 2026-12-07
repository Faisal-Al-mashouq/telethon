"use client";

import { useMemo } from "react";
import { useScreenState } from "@/components/app/useScreenState";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatePanel } from "@/components/ui/StatePanel";
import { CURRENT_REVIEWER, people } from "@/data/fixtures";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { intlLocale } from "@/lib/format";
import { useNow } from "@/store/clock";
import { useDemo } from "@/store/demo";
import { AgentsStrip } from "./AgentsStrip";
import { NeedsReview } from "./NeedsReview";
import { OpenIncidents } from "./OpenIncidents";
import { OwnerSplit } from "./OwnerSplit";
import { StatTiles } from "./StatTiles";
import {
  agentStats,
  dayPart,
  needsReview,
  openIncidents,
  overviewStats,
  ownerSplit,
} from "./select";

const paneHeight = "h-[calc(100dvh-var(--staff-header-h)-var(--presenter-h))]";

/** The staff landing page: what needs the reviewer now, and how the relay is doing. */
export function OverviewScreen() {
  const t = useT("overview");
  const tc = useT("common");
  const l = useL();
  const { locale } = useLocale();
  const data = useDemo((s) => s.data);
  const { state, retry } = useScreenState();
  const now = useNow();

  const view = useMemo(
    () => ({
      stats: overviewStats(data, now),
      review: needsReview(data, now),
      incidents: openIncidents(data, now),
      owners: ownerSplit(data, now),
      agents: agentStats(data, now),
    }),
    [data, now],
  );

  if (state === "loading")
    return <OverviewSkeleton label={tc("states.loading")} />;
  if (state === "error") {
    return (
      <div className={`frame grid place-items-center ${paneHeight}`}>
        <StatePanel kind="error" onRetry={retry} />
      </div>
    );
  }
  if (state === "empty" || Object.keys(data.cases).length === 0) {
    return (
      <div className={`frame grid place-items-center ${paneHeight}`}>
        <StatePanel
          kind="empty"
          title={t("empty.title")}
          body={t("empty.body")}
        />
      </div>
    );
  }

  const { stats } = view;
  const firstName = l(people[CURRENT_REVIEWER].name).split(" ")[0];
  const today = new Intl.DateTimeFormat(intlLocale[locale], {
    weekday: "long",
    day: "numeric",
    month: "long",
    calendar: "gregory",
  }).format(now);
  const summary = stats.review
    ? [
        t("summary.waiting", { count: stats.review }),
        stats.overdue ? t("summary.overdue", { count: stats.overdue }) : "",
      ]
        .filter(Boolean)
        .join(" ")
    : t("summary.clear");

  return (
    <div className={`frame overflow-y-auto ${paneHeight}`}>
      <div className="mx-auto max-w-[68rem] space-y-10 px-10 pt-10 pb-16">
        <header className="space-y-1.5">
          <p className="text-sm text-fg-subtle">{today}</p>
          <h1 className="text-2xl font-semibold tracking-tight">
            {t(`greeting.${dayPart(now)}`, { name: firstName })}
          </h1>
          <p className="text-sm text-fg-muted">{summary}</p>
        </header>

        <StatTiles stats={stats} />

        <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] items-start gap-4">
          <NeedsReview
            data={data}
            entries={view.review}
            total={stats.review}
            now={now}
          />
          <div className="space-y-4">
            <OpenIncidents rows={view.incidents} />
            <OwnerSplit shares={view.owners} />
          </div>
        </div>

        <AgentsStrip stats={view.agents} />
      </div>
    </div>
  );
}

function OverviewSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className={`frame ${paneHeight}`}>
      <div className="mx-auto max-w-[68rem] space-y-10 px-10 pt-10">
        <div className="space-y-2">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-7 w-64" />
          <Skeleton className="h-4 w-80" />
        </div>
        <div className="grid grid-cols-4 gap-3">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-[6.5rem] rounded-xl" />
          ))}
        </div>
        <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-4">
          <Skeleton className="h-80 rounded-xl" />
          <div className="space-y-4">
            <Skeleton className="h-32 rounded-xl" />
            <Skeleton className="h-44 rounded-xl" />
          </div>
        </div>
      </div>
    </div>
  );
}
