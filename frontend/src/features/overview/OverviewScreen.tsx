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
import { intlLocale } from "@/lib/format";
import { useNow } from "@/store/clock";
import { useDemo } from "@/store/demo";
import { NeedsReview } from "./NeedsReview";
import { OpenIncidents } from "./OpenIncidents";
import { OwnerSplit } from "./OwnerSplit";
import { ProofStrip } from "./ProofStrip";
import { RelayHero } from "./RelayHero";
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
  /** Sentinel's server; undefined in local mode, where the page leaves Sentinel out. */
  sentinelApi?: Pick<SentinelApi, "state">;
} = {}) {
  const t = useT("overview");
  const tc = useT("common");
  const l = useL();
  const { locale } = useLocale();
  const data = useDemo((s) => s.data);
  const { state, retry } = useScreenState();
  const now = useNow();
  const snapshot = useSentinelSnapshot(sentinelApi);
  const sentinel = useMemo(
    () => (snapshot ? sentinelSummary(snapshot) : undefined),
    [snapshot],
  );

  const view = useMemo(() => {
    const stats = overviewStats(data, now);
    return {
      stats,
      told: customersUpdated(data, now),
      fixes: fixTimes(data),
      audit: approvalAudit(data),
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

  return (
    <PageContainer>
      <PageHeader
        title={t(`greeting.${dayPart(now)}`, { name: firstName })}
        subtitle={<span className="block max-w-3xl">{t("thesis")}</span>}
        aside={
          <div className="space-y-1 text-end text-sm">
            {sentinel && (
              <p className="flex items-center justify-end gap-1.5 text-xs text-fg-muted">
                <span
                  aria-hidden="true"
                  className="size-1.5 rounded-full bg-success"
                />
                {t("pulse", { count: sentinel.subscribers })}
              </p>
            )}
            <p className="text-fg-subtle">{today}</p>
          </div>
        }
      />

      <RelayHero
        stats={stats}
        agents={view.agents}
        told={view.told}
        l0Resolved={l0ResolvedLast24h}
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
          className="flex items-center gap-3 rounded-xl border border-line px-4 py-3.5 transition-colors hover:bg-sunk"
        >
          <Bot aria-hidden="true" className="size-4 shrink-0 text-fg-muted" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-fg">
              {t("agents.heading")}
            </span>
            <span className="block truncate text-xs text-fg-subtle">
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

      <p className="text-xs text-fg-subtle">{t("sources")}</p>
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
