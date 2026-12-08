"use client";

import { ShieldCheck } from "lucide-react";
import { PageContainer, PageHeader } from "@/components/app/PageContainer";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatePanel } from "@/components/ui/StatePanel";
import { useL, useT } from "@/i18n/I18nProvider";
import { CounterTiles } from "./CounterTiles";
import { EventTicker } from "./EventTicker";
import { Guardrails } from "./Guardrails";
import { HumanQueue } from "./HumanQueue";
import { IncidentDetail } from "./IncidentDetail";
import { IncidentList } from "./IncidentList";
import { LiveBadge } from "./LiveBadge";
import { PlaybookTable } from "./PlaybookTable";
import { selectedIncident, sortIncidents } from "./select";
import type { SentinelSnapshot } from "./types";
import {
  useSentinel,
  useSentinelStream,
  type Announcement,
} from "./useSentinel";

const fill = "min-h-[calc(100dvh-var(--presenter-h)-1rem)]";

/** Sentinel: faults found from Soob's own events, grouped, attributed, fixed and verified. */
export function SentinelScreen() {
  useSentinelStream();
  const t = useT("sentinel");
  const tc = useT("common");
  const snapshot = useSentinel((s) => s.snapshot);
  const connection = useSentinel((s) => s.connection);
  const selectedId = useSentinel((s) => s.selectedIncidentId);
  const busy = useSentinel((s) => s.busy);
  const announcement = useSentinel((s) => s.announcement);

  if (connection === "disabled") {
    return (
      <div className={`grid place-items-center ${fill}`}>
        <StatePanel
          kind="empty"
          title={t("local.title")}
          body={t("local.body")}
        />
      </div>
    );
  }
  if (!snapshot) {
    if (connection === "reconnecting") {
      return (
        <div className={`grid place-items-center ${fill}`}>
          <StatePanel
            kind="error"
            title={t("offline.title")}
            body={t("offline.body")}
          />
        </div>
      );
    }
    return (
      <PageContainer role="status" aria-label={tc("states.loading")}>
        <div className="space-y-2">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-4 w-96" />
        </div>
        <div className="grid grid-cols-6 gap-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-24 rounded-lg" />
          ))}
        </div>
        <div className="grid grid-cols-[22rem_minmax(0,1fr)] gap-4">
          <Skeleton className="h-72 rounded-lg" />
          <Skeleton className="h-96 rounded-lg" />
        </div>
      </PageContainer>
    );
  }

  const { approve, setPlaybook, select } = useSentinel.getState();
  const incidents = sortIncidents(snapshot.incidents);
  const selected = selectedIncident(snapshot, selectedId);

  return (
    <PageContainer>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        aside={
          <LiveBadge
            connection={connection}
            eventsPerSecond={snapshot.live.eventsPerSecond}
            subscribers={snapshot.live.subscribers}
          />
        }
      />
      <CounterTiles
        metrics={snapshot.metrics}
        counters={snapshot.counters}
        assumptions={snapshot.assumptions}
      />
      <div className="grid grid-cols-[22rem_minmax(0,1fr)] items-start gap-4">
        {/* The side column is much shorter than the incident detail: it travels with the page instead of leaving a gap. */}
        <div
          data-testid="sentinel-side"
          className="sticky top-4 max-h-[calc(100dvh-var(--presenter-h)-2rem)] space-y-4 overflow-y-auto overscroll-contain"
        >
          <EventTicker lines={snapshot.ticker} />
          <IncidentList
            incidents={incidents}
            selectedId={selected?.id}
            onSelect={select}
          />
          <HumanQueue
            items={snapshot.humanQueue}
            total={snapshot.counters.escalated}
          />
        </div>
        {selected ? (
          <IncidentDetail
            incident={selected}
            playbooks={snapshot.playbooks}
            busy={Boolean(busy[selected.id])}
            onApprove={(id) => void approve(id)}
            now={snapshot.now}
          />
        ) : (
          <AllClear snapshot={snapshot} />
        )}
      </div>
      <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] items-start gap-4">
        <PlaybookTable
          playbooks={snapshot.playbooks}
          busy={busy}
          onToggle={(id, on) => void setPlaybook(id, on)}
        />
        <Guardrails />
      </div>
      <Announcer announcement={announcement} snapshot={snapshot} />
    </PageContainer>
  );
}

function AllClear({ snapshot }: { snapshot: SentinelSnapshot }) {
  const t = useT("sentinel");
  const precases = snapshot.counters.precasesTotal;
  return (
    <div
      role="status"
      className="flex min-h-96 flex-col items-center justify-center gap-3 rounded-lg border border-line bg-surface px-6 py-12 text-center shadow-e1"
    >
      <span className="grid size-12 place-items-center rounded-full bg-success-soft text-success-fg">
        <ShieldCheck aria-hidden="true" className="size-6" />
      </span>
      <p className="text-lg font-semibold text-fg">{t("allClear.title")}</p>
      <p className="tabular max-w-sm text-base text-fg-muted">
        {precases > 0
          ? t("allClear.bodyStandalone", {
              count: snapshot.live.subscribers,
              precases,
            })
          : t("allClear.body", { count: snapshot.live.subscribers })}
      </p>
    </div>
  );
}

/** Says, politely, when an incident opens or a fix finishes; nothing else. */
function Announcer({
  announcement,
  snapshot,
}: {
  announcement?: Announcement;
  snapshot: SentinelSnapshot;
}) {
  const t = useT("sentinel");
  const l = useL();
  const incident = announcement
    ? snapshot.incidents.find((i) => i.id === announcement.incidentId)
    : undefined;
  const text = !incident
    ? ""
    : announcement?.kind === "opened"
      ? t("announce.opened", { title: l(incident.title) })
      : t("announce.done", {
          verified: incident.remediation.verified,
          escalated: incident.remediation.escalated,
        });
  return (
    <div role="status" aria-live="polite" className="sr-only">
      <span key={announcement?.seq}>{text}</span>
    </div>
  );
}
