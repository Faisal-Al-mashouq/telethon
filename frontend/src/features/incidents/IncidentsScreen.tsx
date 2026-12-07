"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { MouseEvent, ReactNode } from "react";
import { useMemo } from "react";
import { useScreenState } from "@/components/app/useScreenState";
import { AiTag } from "@/components/domain/AiTag";
import { OwnerChip } from "@/components/domain/OwnerChip";
import { SlaTimer } from "@/components/domain/SlaTimer";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatePanel } from "@/components/ui/StatePanel";
import { scenarios } from "@/data/scenarios";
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
      <div
        role="status"
        aria-label={tc("states.loading")}
        className="mx-auto w-full max-w-[88rem] space-y-4 px-6 py-5"
      >
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-4 w-96" />
        <Skeleton className="h-10 w-full" />
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-14 w-full" />
        ))}
      </div>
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
    <div className="mx-auto w-full max-w-[88rem] space-y-5 px-6 py-5">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold">{t("list.heading")}</h1>
          <p className="text-sm text-fg-muted">{t("list.intro")}</p>
        </div>
        {state === "ready" && rows.length > 0 && (
          <p className="tabular text-sm text-fg-muted">
            {t("list.count", { count: rows.length })}
          </p>
        )}
      </header>

      {state === "empty" || rows.length === 0 ? (
        <div className="rounded-lg border border-line bg-surface shadow-e1">
          <StatePanel
            kind="empty"
            title={t("list.emptyTitle")}
            body={t("list.emptyBody")}
          />
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-line bg-surface shadow-e1">
          <table aria-label={t("list.label")} className="w-full text-sm">
            <thead className="bg-sunk text-xs text-fg-muted">
              <tr>
                {cols.map((col) => (
                  <th
                    key={col}
                    scope="col"
                    className="border-b border-line px-3 py-2 text-start font-medium whitespace-nowrap first:ps-5 last:pe-5"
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
    </div>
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
      <td className="w-full max-w-0 px-3 py-3 ps-5">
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
      <td className="tabular px-3 py-3 text-base text-fg">
        {formatNumber(customerCount, locale)}
      </td>
      <td className="px-3 py-3 whitespace-nowrap">
        <span className="inline-flex items-center gap-1.5">
          <OwnerChip
            owner={lead.verdict.owner}
            aggregatorId={lead.verdict.aggregatorId}
          />
          <AiTag confidence={lead.verdict.confidence} />
        </span>
      </td>
      <td className="px-3 py-3 whitespace-nowrap">
        <StageChip stage={stage} />
      </td>
      <td className="px-3 py-3 whitespace-nowrap">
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
      <td className="px-3 py-3 pe-5 whitespace-nowrap text-fg-muted">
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
