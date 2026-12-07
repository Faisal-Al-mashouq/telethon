"use client";

import { useMemo } from "react";
import { useScreenState } from "@/components/app/useScreenState";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatePanel } from "@/components/ui/StatePanel";
import { scorecard } from "@/data/selectors";
import { useT } from "@/i18n/I18nProvider";
import { useNow } from "@/store/clock";
import { useDemo } from "@/store/demo";
import { AggregatorTable } from "./AggregatorTable";
import { AiMetrics } from "./AiMetrics";

const paneHeight = "h-[calc(100dvh-var(--staff-header-h)-var(--presenter-h))]";

/** The support lead's view: how each aggregator performs and how well the AI does. */
export function ScorecardScreen() {
  const t = useT("scorecard");
  const tc = useT("common");
  const data = useDemo((s) => s.data);
  const { state, retry } = useScreenState();
  const now = useNow();
  const score = useMemo(() => scorecard(data, now), [data, now]);

  if (state === "loading")
    return <ScorecardSkeleton label={tc("states.loading")} />;
  if (state === "error") {
    return (
      <div className={`grid place-items-center ${paneHeight}`}>
        <StatePanel kind="error" onRetry={retry} />
      </div>
    );
  }
  if (state === "empty" || score.rows.length === 0) {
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

  return (
    <div className="mx-auto w-full max-w-[80rem] space-y-6 px-6 py-6">
      <header className="space-y-1">
        <h1 className="text-xl font-semibold text-fg">{t("title")}</h1>
        <p className="text-sm text-fg-muted">{t("subtitle")}</p>
      </header>
      <AggregatorTable rows={score.rows} />
      <AiMetrics
        l0Containment={score.l0Containment}
        l0Conversations={score.l0Conversations}
        l1Accuracy={score.l1Accuracy}
        l1Verdicts={score.l1Verdicts}
      />
    </div>
  );
}

function ScorecardSkeleton({ label }: { label: string }) {
  return (
    <div
      role="status"
      aria-label={label}
      className="mx-auto w-full max-w-[80rem] space-y-6 px-6 py-6"
    >
      <div className="space-y-2">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-4 w-80" />
      </div>
      <Skeleton className="h-60 w-full rounded-lg" />
      <div className="space-y-3">
        <Skeleton className="h-5 w-36" />
        <div className="grid grid-cols-2 gap-4">
          <Skeleton className="h-36 rounded-lg" />
          <Skeleton className="h-36 rounded-lg" />
        </div>
      </div>
    </div>
  );
}
