"use client";

import { ShieldAlert, ShieldCheck } from "lucide-react";
import { AiTag } from "@/components/domain/AiTag";
import { HumanStamp } from "@/components/domain/HumanStamp";
import { Button } from "@/components/ui/Button";
import { Chip, type Tone } from "@/components/ui/Chip";
import { aggregators } from "@/data/fixtures";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { formatClock, formatNumber } from "@/lib/format";
import { FixProgressBar } from "./FixProgressBar";
import { progress } from "./select";
import type {
  ApprovalReason,
  Playbook,
  RemediationState,
  SentinelIncident,
} from "./types";

const stateTone: Record<RemediationState, Tone> = {
  idle: "neutral",
  auto_pending: "accent",
  awaiting_approval: "warning",
  running: "accent",
  done: "success",
  blocked_kill_switch: "warning",
};

/** The plan, the human gate in front of it, and how the fixes are verifying. */
export function RemediationPanel({
  incident,
  playbooks,
  busy,
  onApprove,
}: {
  incident: SentinelIncident;
  playbooks: Playbook[];
  busy: boolean;
  onApprove: (incidentId: string) => void;
}) {
  const t = useT("sentinel");
  const l = useL();
  const { locale } = useLocale();
  const r = incident.remediation;
  const p = progress(r);
  const plan = r.playbookIds.map(
    (id) => playbooks.find((pb) => pb.id === id) ?? { id },
  );
  const aggregator = incident.ownerAggregatorId
    ? aggregators[incident.ownerAggregatorId]
    : undefined;
  const reason = (key: ApprovalReason) =>
    key === "blast_radius"
      ? t("remediation.reason.blast_radius", { count: incident.blastRadius })
      : key === "partner_system"
        ? t("remediation.reason.partner_system", {
            aggregator: aggregator
              ? l(aggregator.name)
              : t("remediation.partnerFallback"),
          })
        : t("remediation.reason.risk_tier");
  const awaiting = r.state === "awaiting_approval";
  const automatic =
    !r.needsApproval &&
    (r.state === "auto_pending" || r.state === "running" || r.state === "done");
  const showProgress = p.started || p.done > 0;

  return (
    <section
      aria-labelledby="sentinel-fix"
      className="rounded-lg border border-line bg-surface p-5 shadow-e1"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="sentinel-fix" className="text-md font-semibold">
          {t("remediation.title")}
        </h3>
        <Chip tone={stateTone[r.state]} dot size="md">
          {t(`status.remediation.${r.state}`)}
        </Chip>
      </div>

      <div className="mt-4 space-y-1">
        <p className="text-xs font-medium text-fg-muted">
          {t("remediation.plan")}
        </p>
        <ul className="space-y-1.5">
          {plan.map((pb) => (
            <li
              key={pb.id}
              className="flex flex-wrap items-center gap-2 text-sm"
            >
              <span dir="ltr" className="font-mono text-xs text-fg-subtle">
                {pb.id}
              </span>
              {"action" in pb && (
                <>
                  <span className="text-fg">{l(pb.action)}</span>
                  <Chip tone={pb.runsAt === "soob" ? "accent" : "agg"}>
                    {t(`playbooks.runsAt.${pb.runsAt}`)}
                  </Chip>
                  {pb.risk === "medium" && (
                    <Chip tone="warning">{t("playbooks.risk.medium")}</Chip>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
        {r.creditSar != null && (
          <p className="text-sm text-fg-muted">
            {t("remediation.credit", {
              amount: formatNumber(r.creditSar, locale),
            })}
          </p>
        )}
      </div>

      {awaiting && (
        <div className="mt-4 rounded-md border border-warning-line bg-warning-soft p-4">
          <ul className="space-y-1.5">
            {r.approvalReasons.map((key) => (
              <li
                key={key}
                className="flex items-center gap-2 text-sm font-medium text-fg"
              >
                <ShieldAlert
                  aria-hidden="true"
                  className="size-4 shrink-0 text-warning-fg"
                />
                {reason(key)}
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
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
            <p className="max-w-md text-xs text-fg-muted">
              {t("remediation.policy")}
            </p>
          </div>
        </div>
      )}

      {r.state === "blocked_kill_switch" && (
        <p className="mt-4 flex items-center gap-2 rounded-md border border-warning-line bg-warning-soft px-3 py-2 text-sm text-fg">
          <ShieldAlert
            aria-hidden="true"
            className="size-4 shrink-0 text-warning-fg"
          />
          {t("remediation.killSwitch")}
        </p>
      )}

      {automatic && (
        <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <AiTag />
          <span className="font-medium text-fg">
            {t("remediation.autoActor")}
          </span>
          {r.startedAt != null && (
            <>
              <span aria-hidden="true" className="text-fg-subtle">
                ·
              </span>
              <time
                className="tabular text-fg-muted"
                dateTime={new Date(r.startedAt).toISOString()}
              >
                {formatClock(r.startedAt, locale)}
              </time>
            </>
          )}
          {r.state === "auto_pending" && (
            <p className="w-full text-xs text-fg-muted">
              {t("remediation.autoNote")}
            </p>
          )}
        </div>
      )}

      {r.approval && (
        <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-fg-muted">{t("remediation.approvedBy")}</span>
          <HumanStamp by={r.approval.by} at={r.approval.at} />
        </div>
      )}

      {showProgress && (
        <div className="mt-4 space-y-2">
          <FixProgressBar remediation={r} />
          <ul className="tabular flex flex-wrap gap-x-4 gap-y-1 text-sm">
            <Legend
              dot="bg-success"
              text={t("remediation.progress.verified", { count: p.verified })}
            />
            {p.escalated > 0 && (
              <Legend
                dot="bg-warning"
                text={t("remediation.progress.escalated", {
                  count: p.escalated,
                })}
              />
            )}
            {p.verifying > 0 && (
              <Legend
                dot="bg-accent/45"
                text={t("remediation.progress.verifying", {
                  count: p.verifying,
                })}
              />
            )}
            {p.pending > 0 && (
              <Legend
                dot="bg-sunk ring-1 ring-line-strong"
                text={t("remediation.progress.pending", { count: p.pending })}
              />
            )}
          </ul>
          {r.retried > 0 && (
            <p className="text-xs text-fg-muted">
              {t("remediation.progress.retried", { count: r.retried })}
            </p>
          )}
        </div>
      )}

      <p className="mt-4 text-xs text-fg-subtle">
        {t("remediation.verifyNote")}
      </p>
    </section>
  );
}

function Legend({ dot, text }: { dot: string; text: string }) {
  return (
    <li className="inline-flex items-center gap-1.5 text-fg-muted">
      <span aria-hidden="true" className={`size-2 rounded-full ${dot}`} />
      {text}
    </li>
  );
}
