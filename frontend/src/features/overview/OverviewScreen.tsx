"use client";

import { useMemo } from "react";
import { PageContainer, PageHeader } from "@/components/app/PageContainer";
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
import { RelayFunnel } from "./RelayFunnel";
import { SentinelTile } from "./SentinelTile";
import { SlaHealth } from "./SlaHealth";
import { StatTiles } from "./StatTiles";
import {
  agentStats,
  dayPart,
  needsReview,
  openIncidents,
  overviewStats,
  ownerSplit,
  relayFunnel,
  slaHealth,
  tileTrends,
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

  const view = useMemo(() => {
    const stats = overviewStats(data, now);
    return {
      stats,
      trends: tileTrends(stats),
      relay: relayFunnel(data, now),
      sla: slaHealth(data, now),
      review: needsReview(data, now),
      incidents: openIncidents(data, now),
      owners: ownerSplit(data, now),
      agents: agentStats(data, now),
    };
  }, [data, now]);

  if (state === "loading")
    return <OverviewSkeleton label={tc("states.loading")} />;
  if (state === "error") {
    return (
      <div className={`grid place-items-center ${paneHeight}`}>
        <StatePanel kind="error" onRetry={retry} />
      </div>
    );
  }
  if (state === "empty" || Object.keys(data.cases).length === 0) {
    return (
      <div className={`grid place-items-center ${paneHeight}`}>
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
    <PageContainer>
      <PageHeader
        title={t(`greeting.${dayPart(now)}`, { name: firstName })}
        subtitle={summary}
        aside={<p className="text-sm text-fg-subtle">{today}</p>}
      />

      <StatTiles stats={stats} trends={view.trends} />

      <SentinelTile />

      <div className="grid grid-cols-2 items-start gap-4">
        <NeedsReview
          data={data}
          entries={view.review}
          total={stats.review}
          now={now}
        />
        <div className="space-y-4">
          <SlaHealth lanes={view.sla} />
          <OpenIncidents rows={view.incidents} />
        </div>
      </div>

      <div className="grid grid-cols-2 items-start gap-4">
        <RelayFunnel stages={view.relay} />
        <OwnerSplit shares={view.owners} />
      </div>

      <AgentsStrip stats={view.agents} />
    </PageContainer>
  );
}

function OverviewSkeleton({ label }: { label: string }) {
  return (
    <PageContainer role="status" aria-label={label}>
      <div className="space-y-2">
        <Skeleton className="h-6 w-64" />
        <Skeleton className="h-4 w-80" />
      </div>
      <div className="grid grid-cols-4 gap-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-[6.5rem] rounded-xl" />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Skeleton className="h-80 rounded-xl" />
        <div className="space-y-4">
          <Skeleton className="h-40 rounded-xl" />
          <Skeleton className="h-32 rounded-xl" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Skeleton className="h-52 rounded-xl" />
        <Skeleton className="h-52 rounded-xl" />
      </div>
    </PageContainer>
  );
}
