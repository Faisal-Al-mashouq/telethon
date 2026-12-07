"use client";

import {
  ArrowRight,
  Bot,
  CircleHelp,
  Hourglass,
  Ban,
  Smartphone,
  Wrench,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { OwnerChip } from "@/components/domain/OwnerChip";
import { SlaTimer } from "@/components/domain/SlaTimer";
import { buttonStyles } from "@/components/ui/Button";
import { Chip, type Tone } from "@/components/ui/Chip";
import { REMINDER_THRESHOLDS } from "@/data/engine";
import { aggregators, people } from "@/data/fixtures";
import type { DemoData } from "@/data/state";
import type {
  AggregatorCase,
  AggregatorCaseStatus,
  Incident,
} from "@/data/types";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { formatClock } from "@/lib/format";
import { slaRisk } from "@/lib/sla";
import { incidentStage, soobTeam } from "./select";

const statusTone: Record<AggregatorCaseStatus, Tone> = {
  new: "neutral",
  acknowledged: "agg",
  fixing: "agg",
  fixed: "success",
};

/** Who is fixing it and how long they have left. Before approval: nothing has left Soob. */
export function OwnerStatus({
  data,
  incident,
  now,
}: {
  data: DemoData;
  incident: Incident;
  now: number;
}) {
  const t = useT("incident");
  const l = useL();
  const lead = data.cases[incident.caseIds[0]];
  if (!lead) return null;
  const stage = incidentStage(data, incident, now);
  const { verdict } = lead;
  const ac = incident.aggregatorCaseId
    ? data.aggregatorCases[incident.aggregatorCaseId]
    : undefined;
  const aggregator = verdict.aggregatorId
    ? aggregators[verdict.aggregatorId]
    : undefined;

  let body: ReactNode;
  if (stage === "rejected") {
    body = (
      <Notice icon={<Ban />} title={t("owner.rejectedTitle")}>
        {t("owner.rejectedBody")}
      </Notice>
    );
  } else if (ac) {
    body = <AggregatorClock ac={ac} now={now} />;
  } else if (verdict.owner === "unknown") {
    body = (
      <Notice icon={<CircleHelp />} title={t("owner.unknownTitle")} warning>
        {t("owner.unknownBody")}
      </Notice>
    );
  } else if (verdict.owner === "soob") {
    const team = people[soobTeam(incident.scenarioId)];
    const name = team ? l(team.name) : "";
    const key =
      stage === "fixed"
        ? "owner.soobFixed"
        : stage === "with_owner"
          ? "owner.soobWaiting"
          : "owner.soobBody";
    body = (
      <Notice icon={<Wrench />} title={t("owner.soobTitle")}>
        {t(key, { team: name })}
      </Notice>
    );
  } else if (verdict.owner === "customer") {
    const key =
      stage === "fixed"
        ? "owner.customerFixed"
        : stage === "with_owner"
          ? "owner.customerWaiting"
          : "owner.customerBody";
    body = (
      <Notice icon={<Smartphone />} title={t("owner.customerTitle")}>
        {t(key)}
      </Notice>
    );
  } else {
    const name = aggregator ? l(aggregator.name) : "";
    body = (
      <Notice
        icon={<Hourglass />}
        title={t("owner.waitingTitle")}
        extra={
          aggregator &&
          t("owner.slaTerms", { owner: name, hours: aggregator.slaHours })
        }
      >
        {t("owner.waitingBody", { owner: name })}
      </Notice>
    );
  }

  return (
    <section
      aria-labelledby="owner-heading"
      className="rounded-lg border border-line bg-surface p-5 shadow-e1"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="owner-heading" className="text-md font-semibold">
          {t("owner.heading")}
        </h2>
        <OwnerChip
          owner={verdict.owner}
          aggregatorId={verdict.aggregatorId}
          size="md"
        />
      </div>
      <div className="mt-4">{body}</div>
    </section>
  );
}

function AggregatorClock({ ac, now }: { ac: AggregatorCase; now: number }) {
  const t = useT("incident");
  const tc = useT("common");
  const l = useL();
  const { locale } = useLocale();
  const aggregator = aggregators[ac.aggregatorId];
  const agent = people[`${ac.aggregatorId}-agent`];
  const end = ac.stoppedAt ?? now;
  const used = Math.min(
    1,
    Math.max(0, (end - ac.sentAt) / (ac.slaDueAt - ac.sentAt)),
  );
  const risk =
    ac.stoppedAt !== undefined ? "stopped" : slaRisk(ac.slaDueAt, now);
  const late = ac.stoppedAt !== undefined && ac.stoppedAt > ac.slaDueAt;

  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-xs text-fg-subtle">{t("owner.clock")}</span>
          <SlaTimer
            dueAt={ac.slaDueAt}
            now={now}
            startedAt={ac.sentAt}
            stoppedAt={ac.stoppedAt}
            icon
            className="text-md font-semibold"
          />
        </div>
        <div
          aria-hidden="true"
          data-risk={risk}
          className="relative mt-2 h-1.5 overflow-hidden rounded-full bg-line"
        >
          <div
            className={cn(
              "absolute inset-y-0 start-0 rounded-full",
              risk === "stopped" && (late ? "bg-danger" : "bg-success"),
              risk === "ok" && "bg-accent",
              risk === "warning" && "bg-warning",
              (risk === "critical" || risk === "breached") && "bg-danger",
            )}
            style={{ width: `${Math.max(used * 100, 1)}%` }}
          />
          {REMINDER_THRESHOLDS.map((p) => (
            <span
              key={p}
              className="absolute inset-y-0 w-px bg-surface"
              style={{ insetInlineStart: `${p * 100}%` }}
            />
          ))}
        </div>
      </div>

      <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2 text-base">
        <dt className="text-sm text-fg-muted">{t("owner.status")}</dt>
        <dd>
          <Chip tone={statusTone[ac.status]} dot>
            {tc(`aggStatus.${ac.status}`)}
          </Chip>
        </dd>
        <dt className="text-sm text-fg-muted">{t("owner.sent")}</dt>
        <dd className="flex items-center gap-2 text-fg">
          <time
            className="tabular"
            dateTime={new Date(ac.sentAt).toISOString()}
          >
            {formatClock(ac.sentAt, locale)}
          </time>
          <span className="font-mono text-xs text-fg-subtle" dir="ltr">
            {ac.id}
          </span>
        </dd>
        <dt className="text-sm text-fg-muted">{t("owner.reminders")}</dt>
        <dd className="tabular text-fg">
          {t("owner.remindersValue", {
            count: ac.remindersSent,
            total: REMINDER_THRESHOLDS.length,
          })}
        </dd>
      </dl>

      {aggregator?.agentConnected && agent && (
        <p className="flex items-center gap-2 rounded-md bg-agg-soft px-3 py-2 text-sm text-agg-fg">
          <Bot aria-hidden="true" className="size-4 shrink-0" />
          {t("owner.agent", { agent: l(agent.name) })}
        </p>
      )}

      <Link
        href={`/${locale}/aggregator/cases/${ac.id}`}
        className={cn(
          buttonStyles({ variant: "secondary", size: "sm" }),
          "w-full",
        )}
      >
        {t("owner.openPortal")}
        <ArrowRight aria-hidden="true" className="rtl:-scale-x-100" />
      </Link>
    </div>
  );
}

function Notice({
  icon,
  title,
  warning,
  extra,
  children,
}: {
  icon: ReactNode;
  title: string;
  warning?: boolean;
  extra?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex gap-3 rounded-md border px-3 py-2.5 [&_svg]:mt-0.5 [&_svg]:size-4 [&_svg]:shrink-0",
        warning
          ? "border-warning-line bg-warning-soft [&_svg]:text-warning-fg"
          : "border-line bg-sunk [&_svg]:text-fg-muted",
      )}
    >
      {icon}
      <div className="space-y-0.5">
        <p
          className={cn(
            "text-base font-semibold",
            warning ? "text-warning-fg" : "text-fg",
          )}
        >
          {title}
        </p>
        <p className="text-sm text-pretty text-fg-muted">{children}</p>
        {extra && <p className="text-sm text-pretty text-fg">{extra}</p>}
      </div>
    </div>
  );
}
