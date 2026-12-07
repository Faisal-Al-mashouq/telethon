"use client";

import { Layers } from "lucide-react";
import { RelayTrack } from "@/components/domain/RelayTrack";
import { SlaTimer } from "@/components/domain/SlaTimer";
import { CustomerCount } from "@/components/domain/CustomerCount";
import { Chip } from "@/components/ui/Chip";
import { people } from "@/data/fixtures";
import { scenarios } from "@/data/scenarios";
import { caseGroup, stageAt } from "@/data/selectors";
import type { DemoData } from "@/data/state";
import type { Case } from "@/data/types";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { formatRelative } from "@/lib/format";
import { useChangedWhileWatching } from "@/lib/useChangedWhileWatching";

/** The case's name, where it is on the relay, who holds it and the clock it is on. */
export function CaseHeader({
  data,
  kase,
  now,
}: {
  data: DemoData;
  kase: Case;
  now: number;
}) {
  const t = useT("console");
  const tc = useT("common");
  const l = useL();
  const { locale } = useLocale();
  const stage = stageAt(kase, now);
  const group = caseGroup(data, kase);
  // Watched here, not in the chip: the chip only mounts once the case joins an incident.
  const grew = useChangedWhileWatching(group.length, kase.id);
  const assignee = people[kase.assignee];
  const ac = kase.aggregatorCaseId
    ? data.aggregatorCases[kase.aggregatorCaseId]
    : undefined;
  const reviewDue = Math.min(...group.map((c) => c.slaDueAt));

  return (
    <header className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-sm text-fg-muted">
        <span className="font-mono text-xs" dir="ltr">
          {kase.id}
        </span>
        {kase.incidentId && (
          <>
            <Chip tone="ink" className="gap-1">
              <Layers
                aria-hidden="true"
                className="inline size-3 align-[-2px]"
              />
              <span dir="ltr">{kase.incidentId}</span>
            </Chip>
            <CustomerCount count={group.length} scope={kase.id} grew={grew} />
          </>
        )}
        <span aria-hidden="true">·</span>
        <span>
          {t("header.opened", {
            time: formatRelative(kase.openedAt, now, locale),
          })}
        </span>
        <span>
          {t("header.channel", { channel: tc(`channel.${kase.channel}`) })}
        </span>
        <span aria-hidden="true">·</span>
        <span>
          {t("header.assignee", {
            name: assignee ? l(assignee.name) : kase.assignee,
          })}
        </span>
      </div>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <h1 className="min-w-0 text-xl font-semibold text-balance">
          {l(scenarios[kase.scenarioId].title)}
        </h1>
        <div className="flex shrink-0 items-center gap-4">
          {(stage === "review" || stage === "investigating") && (
            <span className="flex flex-col items-end gap-0.5">
              <span className="text-xs text-fg-subtle">
                {t("header.reviewSla")}
              </span>
              <SlaTimer dueAt={reviewDue} now={now} icon />
            </span>
          )}
          {ac && (
            <span className="flex flex-col items-end gap-0.5">
              <span className="text-xs text-fg-subtle">
                {t("header.ownerSla")}
              </span>
              <SlaTimer
                dueAt={ac.slaDueAt}
                now={now}
                startedAt={ac.sentAt}
                stoppedAt={ac.stoppedAt}
                icon
              />
            </span>
          )}
          <RelayTrack stage={stage} />
        </div>
      </div>
    </header>
  );
}
