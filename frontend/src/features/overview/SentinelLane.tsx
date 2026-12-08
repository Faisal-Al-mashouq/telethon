"use client";

import { ArrowUpRight, Radar } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { AiTag } from "@/components/domain/AiTag";
import { formatLatency } from "@/features/sentinel/format";
import { SentinelOwnerChip } from "@/features/sentinel/SentinelOwnerChip";
import { useLocale, useT } from "@/i18n/I18nProvider";
import type { SentinelSummary } from "./select";

/**
 * Sentinel as a second lane under the relay's stages: it finds, attributes, waits for a person
 * when the fix is big, fixes and tells, before anyone calls. It never feeds L1, so no arrow
 * joins the two lanes, and its counts are never added to the cases'.
 */
export function SentinelLane({ summary: s }: { summary: SentinelSummary }) {
  const t = useT("overview");
  const { locale } = useLocale();
  const sentinelHref = `/${locale}/sentinel`;

  const header = (
    <div className="flex min-w-0 items-center gap-2 text-sm">
      <Radar aria-hidden="true" className="size-4 shrink-0 text-fg-muted" />
      <span className="font-semibold text-fg">{t("lane.heading")}</span>
      <span className="truncate text-fg-muted">
        {s.idle ? t("lane.clear", { count: s.subscribers }) : t("lane.tagline")}
      </span>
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

  if (s.idle) {
    return (
      <div className="flex items-center justify-between gap-4 border-t border-dashed border-line-strong pt-3">
        {header}
        {open}
      </div>
    );
  }

  return (
    <div className="space-y-2.5 border-t border-dashed border-line-strong pt-3">
      <div className="flex items-center justify-between gap-4">
        {header}
        {open}
      </div>
      <ul
        aria-label={t("lane.label")}
        className="grid grid-cols-5 gap-5 text-xs text-fg-subtle"
      >
        <Cell
          main={t("lane.incidents", { count: s.incidents })}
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
            s.lead ? (
              <span className="flex min-w-0 items-center gap-2">
                <SentinelOwnerChip
                  owner={s.lead.owner}
                  aggregatorId={s.lead.ownerAggregatorId}
                  quiet
                />
                <AiTag confidence={s.lead.confidence} />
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
            ) : (
              t("lane.auto")
            )
          }
          sub={[
            s.awaiting.count > 0
              ? t("lane.customers", { count: s.awaiting.customers })
              : t("lane.cap"),
            s.toPerson > 0 && t("lane.toPerson", { count: s.toPerson }),
          ]
            .filter(Boolean)
            .join(" · ")}
        />
        <Cell
          main={t("lane.fixing", { count: s.fixing })}
          sub={t("lane.verified", { count: s.verified })}
        />
        <Cell
          main={t("lane.told", { count: s.told })}
          sub={t("lane.called", { count: s.called })}
        />
      </ul>
    </div>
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
