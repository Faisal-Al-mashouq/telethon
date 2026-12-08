"use client";

import { ConfidenceMeter } from "@/components/domain/ConfidenceMeter";
import { CustomerCount } from "@/components/domain/CustomerCount";
import { Chip } from "@/components/ui/Chip";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { GitCommitHorizontal } from "lucide-react";
import { formatDuration, formatWhen } from "@/lib/format";
import { ApprovalBar } from "./ApprovalBar";
import { CohortTable } from "./CohortTable";
import { EvidenceList } from "./EvidenceList";
import { formatLatency } from "./format";
import { IncidentStatusChip } from "./IncidentStatusChip";
import { LinkedChange } from "./LinkedChange";
import { NotificationPreview } from "./NotificationPreview";
import { RemediationPanel } from "./RemediationPanel";
import { ruleLabelKey } from "./select";
import { SentinelOwnerChip } from "./SentinelOwnerChip";
import { SilentFailureCard } from "./SilentFailureCard";
import { Triangulation } from "./Triangulation";
import type { Playbook, SentinelIncident } from "./types";

/** One incident: who owns it and why, what changed, the fix and what customers are told. */
export function IncidentDetail({
  incident,
  playbooks,
  busy,
  onApprove,
  now,
}: {
  incident: SentinelIncident;
  playbooks: Playbook[];
  busy: boolean;
  onApprove: (incidentId: string) => void;
  /** The server's clock, for dates relative to today. */
  now: number;
}) {
  const t = useT("sentinel");
  const l = useL();
  const { locale } = useLocale();
  const change = incident.linkedChange;

  return (
    <article
      key={incident.id}
      aria-labelledby="sentinel-incident-title"
      className="animate-enter space-y-4"
    >
      <header className="rounded-lg border border-line bg-surface p-5 shadow-e1">
        <div className="flex flex-wrap items-center gap-2">
          <Chip tone="neutral">
            <span dir="ltr" className="font-mono">
              {incident.ruleId}
            </span>
          </Chip>
          <span className="text-xs text-fg-muted">
            {t(ruleLabelKey(incident.ruleId))}
          </span>
        </div>
        <h2
          id="sentinel-incident-title"
          className="mt-2 text-lg font-semibold text-balance text-fg"
        >
          {l(incident.title)}
        </h2>
        <p className="mt-1 text-base text-pretty text-fg-muted">
          {l(incident.summary)}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
          <SentinelOwnerChip
            owner={incident.owner}
            aggregatorId={incident.ownerAggregatorId}
            size="md"
          />
          <CustomerCount count={incident.blastRadius} scope={incident.id} />
          <IncidentStatusChip
            status={incident.status}
            remediation={incident.remediation}
          />
          <span className="flex items-center gap-2 text-sm text-fg-muted">
            {t("detail.confidence")}
            <ConfidenceMeter value={incident.confidence} />
          </span>
        </div>
        <p className="tabular mt-3 flex flex-wrap gap-x-2 text-sm text-fg-muted">
          <span>
            {t("detail.detected", {
              time: formatLatency(incident.detectionLatencyMs, locale),
            })}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {t("detail.affectedSince", {
              time: formatWhen(incident.firstSeen, now, locale),
            })}
          </span>
        </p>
        {change && (
          <p className="mt-2 flex items-center gap-2 text-sm text-fg">
            <GitCommitHorizontal
              aria-hidden="true"
              className="size-4 shrink-0 text-fg-subtle"
            />
            <span className="min-w-0 truncate">{l(change.summary)}</span>
            <span className="tabular shrink-0 font-medium text-warning-fg">
              {t("change.lead", {
                time: formatDuration(change.leadMs, locale),
              })}
            </span>
          </p>
        )}
        <ApprovalBar incident={incident} busy={busy} onApprove={onApprove} />
      </header>

      <Triangulation
        triangulation={incident.triangulation}
        basis={incident.basis}
        owner={incident.owner}
        ownerAggregatorId={incident.ownerAggregatorId}
        confidence={incident.confidence}
      />
      <SilentFailureCard incident={incident} />
      <RemediationPanel
        incident={incident}
        playbooks={playbooks}
        busy={busy}
        onApprove={onApprove}
        approveAbove
      />
      <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start gap-4">
        <LinkedChange change={incident.linkedChange} />
        <CohortTable rows={incident.cohortComparison} />
      </div>
      <NotificationPreview
        notifications={incident.notifications}
        remediation={incident.remediation}
      />
      <EvidenceList items={incident.evidence} />
    </article>
  );
}
