"use client";

import { Check } from "lucide-react";
import { AiTag } from "@/components/domain/AiTag";
import { HumanStamp } from "@/components/domain/HumanStamp";
import { Chip } from "@/components/ui/Chip";
import { aggregators, people } from "@/data/fixtures";
import type { DemoData } from "@/data/state";
import type { Incident, Localized } from "@/data/types";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { formatClock } from "@/lib/format";
import { soobTeam, timelineSteps, type TimelineStep } from "./select";

/** The incident's story: reported, grouped, approved, sent, fixed. Steps still to come are dimmed. */
export function IncidentTimeline({
  data,
  incident,
}: {
  data: DemoData;
  incident: Incident;
}) {
  const t = useT("incident");
  const l = useL();
  const lead = data.cases[incident.caseIds[0]];
  const steps = timelineSteps(data, incident);
  const owner = ownerName(lead?.verdict.aggregatorId, incident);
  const ownerLabel =
    lead?.verdict.owner === "customer"
      ? t("timeline.ownerCustomer")
      : owner
        ? l(owner)
        : t("timeline.ownerUnknown");

  return (
    <section
      aria-labelledby="timeline-heading"
      className="rounded-lg border border-line bg-surface p-5 shadow-e1"
    >
      <h2 id="timeline-heading" className="text-md font-semibold">
        {t("timeline.heading")}
      </h2>
      <ol className="mt-4">
        {steps.map((step, i) => (
          <Step
            key={step.kind}
            step={step}
            last={i === steps.length - 1}
            owner={ownerLabel}
            confidence={lead?.verdict.confidence}
          />
        ))}
      </ol>
    </section>
  );

  function ownerName(
    aggregatorId: string | undefined,
    inc: Incident,
  ): Localized | undefined {
    if (lead?.verdict.owner === "aggregator" && aggregatorId)
      return aggregators[aggregatorId]?.name;
    if (lead?.verdict.owner === "soob")
      return people[soobTeam(inc.scenarioId)]?.name;
    return undefined;
  }
}

function Step({
  step,
  last,
  owner,
  confidence,
}: {
  step: TimelineStep;
  last: boolean;
  owner: string;
  confidence?: number;
}) {
  const t = useT("incident");
  const { done } = step;
  const count = done?.count ?? 0;
  const title =
    step.kind === "grouped" || step.kind === "notified"
      ? t(`timeline.event.${step.kind}`, { count })
      : t(`timeline.event.${step.kind}`, { owner });

  return (
    <li
      data-state={done ? "done" : "pending"}
      className="relative ps-7 pb-4 last:pb-0"
    >
      {!last && (
        <span
          aria-hidden="true"
          className={cn(
            "absolute start-[9px] top-5 bottom-0 w-px",
            done
              ? "bg-accent-line"
              : "border-s border-dashed border-line-strong",
          )}
        />
      )}
      <span
        aria-hidden="true"
        className={cn(
          "absolute start-0 top-0.5 grid size-[19px] place-items-center rounded-full",
          done
            ? step.kind === "rejected"
              ? "bg-danger text-white"
              : "bg-accent text-on-accent"
            : "border border-dashed border-line-strong bg-surface",
        )}
      >
        {done && <Check className="size-3" strokeWidth={3} />}
      </span>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <p
          className={cn(
            "text-base font-medium",
            done ? "text-fg" : "text-fg-subtle",
          )}
        >
          {title}
        </p>
        {!done && (
          <span className="text-xs text-fg-subtle">
            {t("timeline.pending")}
          </span>
        )}
      </div>
      {done ? (
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
          <Actor step={step} confidence={confidence} />
        </div>
      ) : (
        <p className="mt-0.5 text-sm text-fg-subtle">
          {t(`timeline.hint.${step.kind}`, { owner })}
        </p>
      )}
      {step.note && (
        <p className="mt-1.5 border-s-2 border-line-strong ps-2 text-sm text-fg-muted">
          {t("timeline.reason", { reason: step.note })}
        </p>
      )}
    </li>
  );
}

/** Who did it: a person (name + time), an AI (tagged), an agent, or CaseRelay itself. */
function Actor({
  step,
  confidence,
}: {
  step: TimelineStep;
  confidence?: number;
}) {
  const t = useT("incident");
  const l = useL();
  const { locale } = useLocale();
  const done = step.done!;
  if (done.actor === "human") return <HumanStamp by={done.by} at={done.at} />;

  const person = people[done.by];
  const name = person ? l(person.name) : done.by;
  const time = (
    <time
      className="tabular text-sm text-fg-muted"
      dateTime={new Date(done.at).toISOString()}
    >
      {formatClock(done.at, locale)}
    </time>
  );
  if (done.actor === "ai") {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm">
        <AiTag
          confidence={step.kind === "grouped" ? confidence : done.confidence}
        />
        <span className="font-medium text-fg">{name}</span>
        <span aria-hidden="true" className="text-fg-muted">
          ·
        </span>
        {time}
      </span>
    );
  }
  if (done.actor === "agent") {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm">
        <Chip tone="agg">{t("timeline.actor.agent")}</Chip>
        {done.confidence !== undefined && (
          <AiTag confidence={done.confidence} />
        )}
        <span className="font-medium text-fg">{name}</span>
        <span aria-hidden="true" className="text-fg-muted">
          ·
        </span>
        {time}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-fg-muted">
      <Chip tone="neutral">{t("timeline.actor.system")}</Chip>
      {step.kind !== "sent" && (
        <span className="font-medium text-fg">{name}</span>
      )}
      {step.kind !== "sent" && <span aria-hidden="true">·</span>}
      {time}
    </span>
  );
}
