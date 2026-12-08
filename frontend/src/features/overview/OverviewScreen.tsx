"use client";

import { ArrowUpRight, Bot } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { PageContainer, PageHeader } from "@/components/app/PageContainer";
import { useScreenState } from "@/components/app/useScreenState";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatePanel } from "@/components/ui/StatePanel";
import { CURRENT_REVIEWER, people } from "@/data/fixtures";
import { l0ResolvedLast24h } from "@/data/overviewHistory";
import type { SentinelApi } from "@/features/sentinel/sentinelApi";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { TIME_ZONE, intlLocale } from "@/lib/format";
import { useNow } from "@/store/clock";
import { useDemo } from "@/store/demo";
import { NeedsReview } from "./NeedsReview";
import { OpenIncidents } from "./OpenIncidents";
import { OwnerSplit } from "./OwnerSplit";
import { ProofStrip } from "./ProofStrip";
import { cardSurface, RelayHero } from "./RelayHero";
import { SentinelLane } from "./SentinelLane";
import { SlaHealth } from "./SlaHealth";
import {
  agentStats,
  approvalAudit,
  customersUpdated,
  dayPart,
  fixTimes,
  needsReview,
  openIncidents,
  overviewStats,
  ownerSplit,
  sentinelSummary,
  slaHealth,
  stageTrends,
  type SentinelView,
} from "./select";
import { sentinelBackend, useSentinelSnapshot } from "./useSentinelSnapshot";

const paneHeight = "h-[calc(100dvh-var(--staff-header-h)-var(--presenter-h))]";

/**
 * The staff landing page. Says what CaseRelay is, draws the relay live with Sentinel beneath it,
 * proves what it achieved, then hands the reviewer their lists.
 */
export function OverviewScreen({
  sentinelApi = sentinelBackend,
}: {
  /** Sentinel's server; null in local mode, where the page leaves Sentinel out. */
  sentinelApi?: Pick<SentinelApi, "state"> | null;
} = {}) {
  const t = useT("overview");
  const tc = useT("common");
  const l = useL();
  const { locale } = useLocale();
  const data = useDemo((s) => s.data);
  const { state, retry } = useScreenState();
  const now = useNow();
  const feed = useSentinelSnapshot(sentinelApi);
  const sentinel = useMemo((): SentinelView | undefined => {
    if (feed.status === "off") return undefined;
    if (feed.status === "live")
      return { status: "live", summary: sentinelSummary(feed.snapshot) };
    return { status: feed.status };
  }, [feed]);

  const view = useMemo(() => {
    const stats = overviewStats(data, now);
    const agents = agentStats(data, now);
    const told = customersUpdated(data, now);
    return {
      stats,
      told,
      trends: stageTrends(stats, agents, told),
      fixes: fixTimes(data),
      audit: approvalAudit(data),
      sla: slaHealth(data, now),
      review: needsReview(data, now),
      incidents: openIncidents(data, now),
      owners: ownerSplit(data, now),
      agents,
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

  const firstName = l(people[CURRENT_REVIEWER].name).split(" ")[0];
  const today = new Intl.DateTimeFormat(intlLocale[locale], {
    timeZone: TIME_ZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
    calendar: "gregory",
  }).format(now);
  const header = (
    <PageHeader
      title={<span className="block max-w-3xl">{t("headline")}</span>}
      subtitle={t("thesis")}
      aside={
        <div className="space-y-1 text-end text-sm">
          <p className="text-fg">
            {t(`greeting.${dayPart(now)}`, { name: firstName })}
          </p>
          <p className="text-fg-muted">{today}</p>
          {sentinel && sentinel.status !== "lost" && (
            <p className="flex items-center justify-end gap-1.5 text-xs text-fg-muted">
              <span
                aria-hidden="true"
                className={cn(
                  "size-1.5 rounded-full",
                  sentinel.status === "live" ? "bg-success" : "bg-fg-subtle",
                )}
              />
              {sentinel.status === "live" ? t("pulse") : t("pulsePending")}
            </p>
          )}
        </div>
      }
    />
  );

  if (state === "empty" || Object.keys(data.cases).length === 0) {
    return (
      <PageContainer>
        {header}
        {sentinel && <SentinelLane sentinel={sentinel} />}
        <div className="grid place-items-center py-16">
          <StatePanel
            kind="empty"
            title={t("empty.title")}
            body={t("empty.body")}
          />
        </div>
      </PageContainer>
    );
  }

  const { stats } = view;

  return (
    <PageContainer>
      {header}

      <RelayHero
        stats={stats}
        agents={view.agents}
        told={view.told}
        l0Resolved={l0ResolvedLast24h}
        trends={view.trends}
        sentinel={sentinel}
      />

      <ProofStrip
        fixes={view.fixes}
        audit={view.audit}
        agents={view.agents}
        sentinel={sentinel}
      />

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
        <OwnerSplit shares={view.owners} />
        <Link
          href={`/${locale}/agents`}
          className={cn(
            "flex items-center gap-3 rounded-xl px-4 py-3.5 transition-colors hover:bg-sunk",
            cardSurface,
          )}
        >
          <Bot aria-hidden="true" className="size-4 shrink-0 text-fg-muted" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-fg">
              {t("agents.heading")}
            </span>
            <span className="block text-xs text-fg-muted">
              {t("agents.note")}
            </span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 text-xs text-fg-muted">
            {t("agents.open")}
            <ArrowUpRight
              aria-hidden="true"
              className="size-3.5 rtl:-scale-x-100"
            />
          </span>
        </Link>
      </div>

      <p className="text-xs text-fg-muted">
        {sentinel ? t("sources") : t("sourcesLocal")}
      </p>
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
      <Skeleton className="h-[19rem] rounded-xl" />
      <div className="grid grid-cols-4 gap-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-28 rounded-xl" />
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
