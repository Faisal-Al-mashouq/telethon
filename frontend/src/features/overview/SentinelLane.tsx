"use client";

import { ArrowUpRight, Radar } from "lucide-react";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { AiTag } from "@/components/domain/AiTag";
import { Chip, type Tone } from "@/components/ui/Chip";
import { formatLatency } from "@/features/sentinel/format";
import { SentinelOwnerChip } from "@/features/sentinel/SentinelOwnerChip";
import { useLocale, useT } from "@/i18n/I18nProvider";
import {
  laneStatus,
  type LaneIncidentStatus,
  type SentinelSummary,
  type SentinelView,
} from "./select";

/** Sentinel's page draws Fixing in the accent; here the accent belongs to Approve. */
const statusTone: Record<LaneIncidentStatus, Tone> = {
  open: "warning",
  fixing: "neutral",
  fixed: "success",
};
const statusWord = {
  open: "open",
  fixing: "mitigating",
  fixed: "resolved",
} as const;

/** Every fix out, some lines left with a person: Sentinel's chip says "Fixed · N with a person". */
const fixedWithPeople = (only: SentinelSummary["only"]) =>
  only !== undefined &&
  only.status === "mitigating" &&
  laneStatus(only) === "fixed";

/**
 * Sentinel as a second lane under the relay's stages: it finds, attributes, waits for a person
 * when the fix is big, fixes and tells, before anyone calls. It never feeds L1, so no arrow
 * joins the two lanes, and its counts are never added to the cases'. While it connects, or
 * misses a few polls, it keeps its one-line place, so the page never jumps.
 */
export function SentinelLane({ sentinel }: { sentinel: SentinelView }) {
  const t = useT("overview");
  const ts = useT("sentinel");
  const { locale } = useLocale();
  const sentinelHref = `/${locale}/sentinel`;
  const s = sentinel.status === "live" ? sentinel.summary : undefined;

  const status =
    sentinel.status === "pending"
      ? t("lane.pending")
      : sentinel.status === "lost"
        ? t("lane.lost")
        : s?.idle
          ? t("lane.clear", { count: s.subscribers })
          : t("lane.tagline");
  const header = (
    <div className="flex min-w-0 items-center gap-2 text-sm">
      <Radar aria-hidden="true" className="size-4 shrink-0 text-fg-muted" />
      <span className="font-semibold text-fg">{t("lane.heading")}</span>
      <span className="truncate text-fg-muted">{status}</span>
    </div>
  );
  const open = (
    <Link
      href={sentinelHref}
      className="inline-flex shrink-0 items-center gap-1 text-xs text-fg-muted hover:text-fg"
    >
      {t("lane.open")}
      <ArrowUpRight aria-hidden="true" className="size-3.5 rtl:-scale-x-100" />
    </Link>
  );

  if (!s || s.idle) {
    return (
      <div className="flex items-center justify-between gap-4 border-t border-dashed border-line-strong pt-3">
        {header}
        {open}
      </div>
    );
  }

  const single = s.owners.length <= 1;
  return (
    <div className="space-y-2.5 border-t border-dashed border-line-strong pt-3">
      <div className="flex items-center justify-between gap-4">
        {header}
        {open}
      </div>
      <ul
        aria-label={t("lane.label")}
        className="grid grid-cols-5 gap-5 text-xs text-fg-muted"
      >
        <Cell
          main={
            <span className="flex flex-col gap-0.5">
              {ts("incidents.count", { count: s.incidents })}
              <IncidentStatuses summary={s} />
            </span>
          }
          sub={[
            t("lane.affected", { count: s.affected }),
            s.detectionP50Ms !== undefined &&
              t("lane.latency", {
                value: formatLatency(s.detectionP50Ms, locale),
              }),
          ]
            .filter(Boolean)
            .join(" · ")}
        />
        <Cell
          main={
            single && s.lead ? (
              <span className="flex min-w-0 items-center gap-2">
                <SentinelOwnerChip
                  owner={s.lead.owner}
                  aggregatorId={s.lead.ownerAggregatorId}
                  quiet
                />
                <AiTag confidence={s.lead.confidence} />
              </span>
            ) : s.owners.length > 1 ? (
              <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5">
                {s.owners.map((o) => (
                  <span
                    key={`${o.owner}-${o.aggregatorId ?? ""}`}
                    className="inline-flex items-center gap-1"
                  >
                    <SentinelOwnerChip
                      owner={o.owner}
                      aggregatorId={o.aggregatorId}
                      quiet
                    />
                    <span className="tabular text-fg-muted">{o.count}</span>
                  </span>
                ))}
              </span>
            ) : (
              "—"
            )
          }
          sub={t("lane.attributed")}
        />
        <Cell
          main={
            s.awaiting.count > 0 ? (
              <Link
                href={sentinelHref}
                className="underline decoration-line-strong underline-offset-2 hover:decoration-current"
              >
                {t("lane.awaiting", { count: s.awaiting.count })}
              </Link>
            ) : s.approved.count > 0 ? (
              t("lane.approved", { count: s.approved.count })
            ) : (
              t("lane.auto")
            )
          }
          sub={[
            s.awaiting.count > 0
              ? t("lane.customers", { count: s.awaiting.customers })
              : s.approved.count > 0
                ? t("lane.customers", { count: s.approved.customers })
                : t("lane.cap"),
            s.toPerson > 0 &&
              !fixedWithPeople(s.only) &&
              t("lane.toPerson", { count: s.toPerson }),
          ]
            .filter(Boolean)
            .join(" · ")}
        />
        <Cell
          main={t("lane.fixing", { count: s.fixing })}
          sub={t("lane.verified", { count: s.verified })}
        />
        <Cell
          main={t("lane.updates", { count: s.updates })}
          sub={t("lane.contacts", { count: s.contacts })}
        />
      </ul>
    </div>
  );
}

/**
 * The incidents in Sentinel's own status words, so the lane never says "open" for one its page
 * calls Fixed. A lone incident reads exactly as its chip there ("Fixed · 3 with a person").
 */
function IncidentStatuses({ summary }: { summary: SentinelSummary }) {
  const t = useT("overview");
  const ts = useT("sentinel");
  const { only, statuses } = summary;
  if (only) {
    const status = laneStatus(only);
    return (
      <Chip plain dot tone={statusTone[status]}>
        {fixedWithPeople(only)
          ? ts("status.incident.fixedWithPeople", {
              count: only.remediation.escalated,
            })
          : ts(`status.incident.${statusWord[status]}`)}
      </Chip>
    );
  }
  const shown = (Object.keys(statuses) as LaneIncidentStatus[]).filter(
    (k) => statuses[k] > 0,
  );
  return (
    <span className="flex flex-wrap items-center gap-x-1">
      {shown.map((k, i) => (
        <Fragment key={k}>
          {i > 0 && " · "}
          <Chip plain dot tone={statusTone[k]}>
            {t("lane.statusCount", {
              status: ts(`status.incident.${statusWord[k]}`),
              count: statuses[k],
            })}
          </Chip>
        </Fragment>
      ))}
    </span>
  );
}

function Cell({ main, sub }: { main: ReactNode; sub: string }) {
  return (
    <li className="min-w-0 space-y-0.5 px-4">
      <div className="tabular truncate text-sm font-medium text-fg">{main}</div>
      <p className="tabular line-clamp-2">{sub}</p>
    </li>
  );
}
