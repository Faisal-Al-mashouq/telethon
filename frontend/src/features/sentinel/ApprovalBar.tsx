"use client";

import { ShieldAlert, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { aggregators } from "@/data/fixtures";
import { useL, useT } from "@/i18n/I18nProvider";
import type { ApprovalReason, SentinelIncident } from "./types";

/** "312 customers is over the 200 cap", "Runs on Nova Mobile's systems", … */
export function useApprovalReason(incident: SentinelIncident) {
  const t = useT("sentinel");
  const l = useL();
  const aggregator = incident.ownerAggregatorId
    ? aggregators[incident.ownerAggregatorId]
    : undefined;
  return (key: ApprovalReason) =>
    key === "blast_radius"
      ? t("remediation.reason.blast_radius", { count: incident.blastRadius })
      : key === "partner_system"
        ? t("remediation.reason.partner_system", {
            aggregator: aggregator
              ? l(aggregator.name)
              : t("remediation.partnerFallback"),
          })
        : t("remediation.reason.risk_tier");
}

/** The one button that lets Sentinel act on the incident's customers. */
export function ApproveButton({
  incident,
  busy,
  onApprove,
}: {
  incident: SentinelIncident;
  busy: boolean;
  onApprove: (incidentId: string) => void;
}) {
  const t = useT("sentinel");
  return (
    <Button
      variant="primary"
      size="lg"
      disabled={busy}
      aria-label={t("remediation.approveLabel", {
        count: incident.blastRadius,
      })}
      onClick={() => onApprove(incident.id)}
    >
      <ShieldCheck aria-hidden="true" />
      {busy
        ? t("remediation.approving")
        : t("remediation.approve", { count: incident.blastRadius })}
    </Button>
  );
}

/**
 * The approval in the incident's header, so the presenter never scrolls for it (and the counter
 * tiles stay in view while the fix runs). The Fix panel below keeps the plan and the policy.
 */
export function ApprovalBar({
  incident,
  busy,
  onApprove,
}: {
  incident: SentinelIncident;
  busy: boolean;
  onApprove: (incidentId: string) => void;
}) {
  const t = useT("sentinel");
  const reason = useApprovalReason(incident);
  const r = incident.remediation;
  if (r.state !== "awaiting_approval") return null;
  return (
    <div
      role="group"
      aria-label={t("status.remediation.awaiting_approval")}
      className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md border border-warning-line bg-warning-soft p-3"
    >
      <ApproveButton incident={incident} busy={busy} onApprove={onApprove} />
      <ul className="flex min-w-0 flex-1 flex-wrap gap-x-4 gap-y-1">
        {r.approvalReasons.map((key) => (
          <li
            key={key}
            className="flex items-center gap-1.5 text-sm font-medium text-fg"
          >
            <ShieldAlert
              aria-hidden="true"
              className="size-4 shrink-0 text-warning-fg"
            />
            {reason(key)}
          </li>
        ))}
      </ul>
    </div>
  );
}
