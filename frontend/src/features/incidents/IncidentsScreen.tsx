"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { MouseEvent, ReactNode } from "react";
import { useMemo } from "react";
import { PageContainer, PageHeader } from "@/components/app/PageContainer";
import { useScreenState } from "@/components/app/useScreenState";
import { AiTag } from "@/components/domain/AiTag";
import { OwnerChip } from "@/components/domain/OwnerChip";
import { SlaTimer } from "@/components/domain/SlaTimer";
import { Inbox } from "lucide-react";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatePanel } from "@/components/ui/StatePanel";
import { scenarios } from "@/data/scenarios";
import {
  sentinelBackend,
  useSentinelSnapshot,
} from "@/features/overview/useSentinelSnapshot";
import { HistoryPanel } from "@/features/sentinel/HistoryPanel";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { formatNumber, formatRelative } from "@/lib/format";
import { useNow } from "@/store/clock";
import { useDemo } from "@/store/demo";
import { StageChip } from "./StageChip";
import { incidentRows, type IncidentRow } from "./select";

const fill = "min-h-[calc(100dvh-var(--staff-header-h)-var(--presenter-h))]";
const cols = [
  "incident",
  "customers",
  "owner",
  "stage",
  "clock",
  "opened",
] as const;

/** Every incident L1 has grouped, open and most at risk first. */
export function IncidentsScreen() {
  const t = useT("incident");
  const tc = useT("common");
  const data = useDemo((s) => s.data);
  const { state, retry } = useScreenState();
  const now = useNow();
  const rows = useMemo(() => incidentRows(data, now), [data, now]);

  if (state === "loading") {
    return (
      <PageContainer role="status" aria-label={tc("states.loading")}>
        <div className="space-y-2">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-4 w-96" />
        </div>
        <Skeleton className="h-60 w-full rounded-lg" />
      </PageContainer>
    );
  }
  if (state === "error") {
    return (
      <div className={`grid place-items-center ${fill}`}>
        <StatePanel kind="error" onRetry={retry} />
      </div>
    );
  }

  return (
    <PageContainer>
      <PageHeader
        title={t("list.heading")}
        subtitle={t("list.intro")}
        aside={
          state === "ready" &&
          rows.length > 0 && (
            <p className="tabular text-sm text-fg-muted">
              {t("list.count", { count: rows.length })}
            </p>
          )
        }
      />

      {state === "empty" || rows.length === 0 ? (
        // One line: the Sentinel section below keeps the page from looking empty.
        <div
          role="status"
          className="flex items-start gap-3 rounded-lg border border-line bg-surface px-4 py-3 shadow-e1"
        >
          <Inbox
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0 text-fg-subtle"
          />
          <p className="min-w-0 text-sm">
            <span className="font-semibold text-fg">
              {t("list.emptyTitle")}
            </span>
            <span className="text-fg-muted"> · {t("list.emptyBody")}</span>
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-line bg-surface shadow-e1">
          <table
            aria-label={t("list.label")}
            className="w-full border-collapse text-base"
          >
            <thead>
              <tr className="border-b border-line bg-sunk text-sm text-fg-muted">
                {cols.map((col) => (
                  <th
                    key={col}
                    scope="col"
                    className="px-5 py-2 text-start font-medium whitespace-nowrap"
                  >
                    {t(`list.col.${col}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <Row key={row.incident.id} row={row} now={now} />
              ))}
            </tbody>
          </table>
        </div>
      )}
      <SentinelSection now={now} />
    </PageContainer>
  );
}

/** Asks Sentinel's state rarely: only the cost per contact is needed, to match its page. */
const SENTINEL_POLL_MS = 30_000;
/** SENTINEL_COST_PER_CONTACT_SAR's default, when Sentinel isn't there to ask. */
const DEFAULT_COST_PER_CONTACT_SAR = 6.59;

/**
 * What Sentinel found before anyone called, from its own sample week. Kept apart from the relay
 * incidents above: the two customer counts are never added together.
 */
function SentinelSection({ now }: { now: number }) {
  const feed = useSentinelSnapshot(sentinelBackend, SENTINEL_POLL_MS);
  const live = feed.status === "live" ? feed.snapshot : undefined;
  return (
    <HistoryPanel
      variant="compact"
      now={live?.now ?? now}
      costPerContactSar={
        live?.assumptions.costPerContactSar ?? DEFAULT_COST_PER_CONTACT_SAR
      }
    />
  );
}

function Row({ row, now }: { row: IncidentRow; now: number }) {
  const t = useT("incident");
  const l = useL();
  const { locale } = useLocale();
  const router = useRouter();
  const { incident, lead, stage, customerCount, reviewDueAt } = row;
  const ac = row.aggregatorCase;
  const href = `/${locale}/incidents/${incident.id}`;

  // The whole row opens the incident; the title link is the keyboard path.
  const open = (e: MouseEvent) => {
    if ((e.target as HTMLElement).closest("a, button")) return;
    router.push(href);
  };

  return (
    <tr
      onClick={open}
      className="cursor-pointer border-b border-line last:border-b-0 hover:bg-sunk [&>td]:align-middle"
    >
      <td className="w-full max-w-0 px-5 py-3.5">
        <Link
          href={href}
          className="block truncate rounded-sm font-semibold text-fg hover:text-accent-fg"
        >
          {l(scenarios[incident.scenarioId].title)}
        </Link>
        <span
          dir="ltr"
          className="font-mono text-xs whitespace-nowrap text-fg-subtle"
        >
          {incident.id}
        </span>
      </td>
      <td className="tabular px-5 py-3.5 text-fg">
        {formatNumber(customerCount, locale)}
      </td>
      <td className="px-5 py-3.5 whitespace-nowrap">
        <span className="inline-flex items-center gap-1.5">
          <OwnerChip
            owner={lead.verdict.owner}
            aggregatorId={lead.verdict.aggregatorId}
          />
          <AiTag />
        </span>
      </td>
      <td className="px-5 py-3.5 whitespace-nowrap">
        <StageChip stage={stage} />
      </td>
      <td className="px-5 py-3.5 whitespace-nowrap">
        {reviewDueAt !== undefined ? (
          <Clock label={t("list.reviewDue")}>
            <SlaTimer dueAt={reviewDueAt} now={now} />
          </Clock>
        ) : ac ? (
          <Clock label={t("list.ownerFix")}>
            <SlaTimer
              dueAt={ac.slaDueAt}
              now={now}
              startedAt={ac.sentAt}
              stoppedAt={ac.stoppedAt}
            />
          </Clock>
        ) : (
          <span className="text-fg-subtle">{t("list.noClock")}</span>
        )}
      </td>
      <td className="px-5 py-3.5 text-sm whitespace-nowrap text-fg-muted">
        {formatRelative(lead.openedAt, now, locale)}
      </td>
    </tr>
  );
}

function Clock({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span className="flex flex-col gap-0.5">
      <span className="text-xs text-fg-subtle">{label}</span>
      {children}
    </span>
  );
}
