"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";
import { useScreenState } from "@/components/app/useScreenState";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatePanel } from "@/components/ui/StatePanel";
import { scenarios } from "@/data/scenarios";
import { decidedQueue, reviewQueue, stageAt } from "@/data/selectors";
import type { Case, CaseStage } from "@/data/types";
import { useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { useChangedWhileWatching } from "@/lib/useChangedWhileWatching";
import { useNow } from "@/store/clock";
import { useDemo } from "@/store/demo";
import { ActionRail } from "./ActionRail";
import { CaseHeader } from "./CaseHeader";
import { CaseQueue } from "./CaseQueue";
import { CustomerSummary } from "./CustomerSummary";
import { EvidencePanel } from "./EvidencePanel";
import { InvestigatingSteps } from "./InvestigatingSteps";
import { L1Checks } from "./L1Checks";
import { OperatorComparison } from "./OperatorComparison";
import { ReturnedNote } from "./ReturnedNote";
import { StandingApproval } from "./StandingApproval";
import { useL1Run } from "./useL1Run";
import { VerdictCard } from "./VerdictCard";

const paneHeight = "h-[calc(100dvh-var(--staff-header-h)-var(--presenter-h))]";

/** The L2 review console: queue, case, decision. */
export function ConsoleScreen() {
  const t = useT("console");
  const tc = useT("common");
  const data = useDemo((s) => s.data);
  const { state, retry } = useScreenState();
  const now = useNow();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const caseParam = params.get("case");

  const entries = useMemo(() => reviewQueue(data, now), [data, now]);
  const decided = useMemo(() => decidedQueue(data), [data]);
  // Nothing opens until the reviewer picks a case; the URL then holds it, so deciding a case
  // keeps it on screen rather than swapping to the next one.
  const selectedId = caseParam ?? "";
  const kase = selectedId ? data.cases[selectedId] : undefined;

  const select = useCallback(
    (id: string) => {
      const next = new URLSearchParams(params.toString());
      next.set("case", id);
      next.delete("state");
      router.replace(`${pathname}?${next.toString()}`, { scroll: false });
    },
    [params, pathname, router],
  );

  if (state === "loading")
    return <ConsoleSkeleton label={tc("states.loading")} />;
  if (state === "error") {
    return (
      <div className={`frame grid place-items-center ${paneHeight}`}>
        <StatePanel kind="error" onRetry={retry} />
      </div>
    );
  }
  if (state === "empty" || (entries.length === 0 && decided.length === 0)) {
    return (
      <div className={`frame grid place-items-center ${paneHeight}`}>
        <StatePanel
          kind="empty"
          title={t("queue.emptyTitle")}
          body={t("queue.emptyBody")}
        />
      </div>
    );
  }

  const stage = kase ? stageAt(kase, now) : undefined;

  return (
    <div className={`grid grid-cols-[20rem_minmax(0,1fr)] gap-2 ${paneHeight}`}>
      <aside
        aria-label={t("queue.label")}
        className="glass relative flex min-h-0 flex-col rounded-2xl"
      >
        <CaseQueue
          data={data}
          entries={entries}
          decided={decided}
          selectedId={selectedId}
          onSelect={select}
          now={now}
        />
      </aside>

      <div
        className={cn(
          "frame grid min-h-0 overflow-hidden",
          kase && "grid-cols-[minmax(0,1fr)_20rem]",
        )}
      >
        <div className="relative min-h-0 overflow-y-auto">
          {!kase ? (
            <StatePanel
              kind={selectedId ? "not-found" : "empty"}
              title={selectedId ? undefined : t("select.title")}
              body={selectedId ? undefined : t("select.body")}
              className="h-full"
            />
          ) : (
            <div className="mx-auto max-w-[46rem] space-y-10 px-10 pt-9 pb-16">
              <CaseHeader data={data} kase={kase} now={now} />
              <CustomerSummary data={data} kase={kase} />
              <div data-slot="findings" className="space-y-10 pt-4">
                <Findings kase={kase} now={now} stage={stage} />
              </div>
            </div>
          )}
        </div>

        {kase && (
          <aside className="relative flex min-h-0 flex-col overflow-y-auto border-s border-line">
            <ActionRail key={kase.id} data={data} kase={kase} now={now} />
          </aside>
        )}
      </div>
    </div>
  );
}

function ConsoleSkeleton({ label }: { label: string }) {
  return (
    <div
      role="status"
      aria-label={label}
      className={`grid grid-cols-[20rem_minmax(0,1fr)] gap-2 ${paneHeight}`}
    >
      <div className="glass space-y-2 rounded-2xl p-4">
        <Skeleton className="h-5 w-24" />
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-12 w-full" />
        ))}
      </div>
      <div className="frame grid grid-cols-[minmax(0,1fr)_20rem] overflow-hidden">
        <div className="mx-auto w-full max-w-[46rem] space-y-6 px-10 pt-9">
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-7 w-2/3" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
        <div className="space-y-3 border-s border-line p-6">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-8 w-full" />
        </div>
      </div>
    </div>
  );
}

/**
 * L1's steps while it works, then its verdict and evidence. When L1 finishes while the reviewer
 * watches, the verdict rises in and the evidence follows; arriving at a case shows them still.
 */
function Findings({
  kase,
  now,
  stage,
}: {
  kase: Case;
  now: number;
  stage: CaseStage | undefined;
}) {
  const data = useDemo((s) => s.data);
  const investigating = stage === "investigating";
  const arrived = useChangedWhileWatching(investigating, kase.id);
  const run = useL1Run(kase.id, investigating);
  if (investigating)
    return <InvestigatingSteps kase={kase} now={now} run={run} />;
  const { peers } = scenarios[kase.scenarioId].evidence;
  return (
    <>
      <ReturnedNote kase={kase} />
      <VerdictCard
        kase={kase}
        className={arrived ? "animate-enter" : undefined}
      />
      {peers && (
        <OperatorComparison
          peers={peers}
          ownerId={kase.verdict?.aggregatorId}
          className={
            arrived
              ? "animate-enter [--enter-rise:4px] [animation-delay:40ms]"
              : undefined
          }
        />
      )}
      <StandingApproval data={data} kase={kase} />
      <EvidencePanel
        evidence={scenarios[kase.scenarioId].evidence}
        className={
          arrived
            ? "animate-enter [--enter-rise:4px] [animation-delay:60ms]"
            : undefined
        }
      />
      {run && <L1Checks run={run} />}
    </>
  );
}
