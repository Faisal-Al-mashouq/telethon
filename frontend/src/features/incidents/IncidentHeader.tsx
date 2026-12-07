"use client";

import { ArrowLeft, Layers, SquareArrowOutUpRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { OwnerChip } from "@/components/domain/OwnerChip";
import { RelayTrack } from "@/components/domain/RelayTrack";
import { SlaTimer } from "@/components/domain/SlaTimer";
import { buttonStyles } from "@/components/ui/Button";
import { CustomerCount } from "@/components/domain/CustomerCount";
import { Chip } from "@/components/ui/Chip";
import { scenarios } from "@/data/scenarios";
import type { DemoData } from "@/data/state";
import type { Incident } from "@/data/types";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { formatRelative } from "@/lib/format";
import { StageChip } from "./StageChip";
import { incidentRows } from "./select";

/** The incident's name, size, owner, stage and the clock it is on. */
export function IncidentHeader({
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
  const { locale } = useLocale();
  const row = incidentRows(data, now).find(
    (r) => r.incident.id === incident.id,
  );
  if (!row) return null;
  const { lead, stage, customerCount, reviewDueAt, aggregatorCase: ac } = row;

  return (
    <header className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-sm text-fg-muted">
        <Link
          href={`/${locale}/incidents`}
          className="inline-flex items-center gap-1 rounded-sm font-medium text-fg-muted hover:text-fg"
        >
          <ArrowLeft aria-hidden="true" className="size-3.5 rtl:-scale-x-100" />
          {t("header.all")}
        </Link>
        <span aria-hidden="true">/</span>
        <Chip tone="ink" className="gap-1">
          <Layers
            aria-hidden="true"
            className="me-1 inline size-3 align-[-2px]"
          />
          <span dir="ltr" className="font-mono">
            {incident.id}
          </span>
        </Chip>
        <CustomerCount count={customerCount} scope={incident.id} />
        <span aria-hidden="true">·</span>
        <span>
          {t("header.opened", {
            time: formatRelative(lead.openedAt, now, locale),
          })}
        </span>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-3">
        <div className="min-w-0 space-y-2">
          <h1 className="text-xl font-semibold text-balance">
            {l(scenarios[incident.scenarioId].title)}
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            <StageChip stage={stage} />
            <span className="sr-only">{t("header.owner")}</span>
            <OwnerChip
              owner={lead.verdict.owner}
              aggregatorId={lead.verdict.aggregatorId}
            />
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-5">
          {reviewDueAt !== undefined && (
            <Clock label={t("header.reviewSla")}>
              <SlaTimer dueAt={reviewDueAt} now={now} icon />
            </Clock>
          )}
          {ac && (
            <Clock label={t("header.ownerSla")}>
              <SlaTimer
                dueAt={ac.slaDueAt}
                now={now}
                startedAt={ac.sentAt}
                stoppedAt={ac.stoppedAt}
                icon
              />
            </Clock>
          )}
          <RelayTrack stage={stage} />
          <Link
            href={`/${locale}/console?case=${lead.id}`}
            className={buttonStyles({ variant: "secondary", size: "sm" })}
          >
            {t("header.openCase")}
            <SquareArrowOutUpRight
              aria-hidden="true"
              className="rtl:-scale-x-100"
            />
          </Link>
        </div>
      </div>
    </header>
  );
}

function Clock({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span className="flex flex-col items-end gap-0.5">
      <span className="text-xs text-fg-subtle">{label}</span>
      {children}
    </span>
  );
}
