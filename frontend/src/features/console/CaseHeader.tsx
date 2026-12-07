"use client";

import { Layers } from "lucide-react";
import type { ReactNode } from "react";
import { RelayTrack } from "@/components/domain/RelayTrack";
import { SlaTimer } from "@/components/domain/SlaTimer";
import { CustomerCount } from "@/components/domain/CustomerCount";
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
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-2 text-xs text-fg-subtle">
          <span className="font-mono" dir="ltr">
            {kase.id}
          </span>
          {kase.incidentId && (
            <>
              <span aria-hidden="true">/</span>
              <span className="inline-flex items-center gap-1 text-fg-muted">
                <Layers aria-hidden="true" className="size-3" />
                <span dir="ltr">{kase.incidentId}</span>
              </span>
              <CustomerCount count={group.length} scope={kase.id} grew={grew} />
            </>
          )}
        </div>
        <RelayTrack stage={stage} />
      </div>
      <h1 className="text-2xl font-semibold tracking-tight text-balance">
        {l(scenarios[kase.scenarioId].title)}
      </h1>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm text-fg-muted">
        {(stage === "review" || stage === "investigating") && (
          <Meta label={t("header.reviewSla")}>
            <SlaTimer dueAt={reviewDue} now={now} icon />
          </Meta>
        )}
        {ac && (
          <Meta label={t("header.ownerSla")}>
            <SlaTimer
              dueAt={ac.slaDueAt}
              now={now}
              startedAt={ac.sentAt}
              stoppedAt={ac.stoppedAt}
              icon
            />
          </Meta>
        )}
        <span>
          {t("header.assignee", {
            name: assignee ? l(assignee.name) : kase.assignee,
          })}
        </span>
        <span className="text-fg-subtle">
          {t("header.opened", {
            time: formatRelative(kase.openedAt, now, locale),
          })}{" "}
          {t("header.channel", { channel: tc(`channel.${kase.channel}`) })}
        </span>
      </div>
    </header>
  );
}

function Meta({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="text-fg-subtle">{label}</span>
      {children}
    </span>
  );
}
