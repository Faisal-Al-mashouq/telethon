"use client";

import { useId, type ReactNode } from "react";
import { AiTag } from "@/components/domain/AiTag";
import { useLocale, useT } from "@/i18n/I18nProvider";
import { formatDuration, formatNumber, formatPercent } from "@/lib/format";
import { SampleTag } from "./SampleTag";
import type {
  AgentStats,
  SentinelSummary,
  approvalAudit,
  fixTimes,
} from "./select";

/**
 * What CaseRelay achieved, as four checkable claims under the hero: hours not days, a person
 * approves, found before the call (only while Sentinel is connected) and AI you can check.
 * Every figure is the live demo's, except the 30-day record, which wears the sample tag.
 */
export function ProofStrip({
  fixes,
  audit,
  agents,
  sentinel,
}: {
  fixes: ReturnType<typeof fixTimes>;
  audit: ReturnType<typeof approvalAudit>;
  agents: AgentStats;
  sentinel?: SentinelSummary;
}) {
  const t = useT("overview");
  const { locale } = useLocale();
  const headingId = useId();
  const { avgConfidence, accuracy } = agents.l1;

  return (
    <section aria-labelledby={headingId} className="space-y-2">
      <h2
        id={headingId}
        className="text-[11px] font-semibold text-fg-subtle uppercase ltr:tracking-wide"
      >
        {t("proof.label")}
      </h2>
      <ul
        className={
          sentinel ? "grid grid-cols-4 gap-4" : "grid grid-cols-3 gap-4"
        }
      >
        <Item
          title={t("proof.hours.title")}
          value={
            "longestMs" in fixes
              ? formatDuration(fixes.longestMs, locale)
              : undefined
          }
          caption={
            "longestMs" in fixes
              ? t("proof.hours.caption", { count: fixes.count })
              : t("proof.hours.none")
          }
          extra={
            <>
              {"medianMs" in fixes &&
                fixes.count > 1 &&
                `${t("proof.hours.median", { value: formatDuration(fixes.medianMs, locale) })} · `}
              {t("proof.hours.before")}
            </>
          }
        />
        <Item
          title={t("proof.person.title")}
          value={
            audit.sent > 0
              ? t("proof.person.value", {
                  approved: audit.approved,
                  sent: audit.sent,
                })
              : undefined
          }
          caption={
            audit.sent > 0 ? t("proof.person.caption") : t("proof.person.none")
          }
          extra={t("proof.person.sentinel")}
        />
        {sentinel && (
          <Item
            title={t("proof.before.title")}
            value={
              sentinel.idle ? undefined : formatNumber(sentinel.told, locale)
            }
            caption={
              sentinel.idle
                ? t("proof.before.idle", { count: sentinel.subscribers })
                : t("proof.before.caption")
            }
            extra={
              sentinel.idle
                ? undefined
                : t("proof.before.called", { count: sentinel.called })
            }
          />
        )}
        <Item
          title={t("proof.ai.title")}
          value={
            avgConfidence === undefined
              ? undefined
              : formatPercent(avgConfidence, locale)
          }
          tag={
            avgConfidence === undefined ? undefined : (
              <AiTag confidence={avgConfidence} />
            )
          }
          caption={
            avgConfidence === undefined
              ? t("proof.ai.none")
              : t("proof.ai.caption")
          }
          extra={
            <span className="inline-flex flex-wrap items-center gap-1.5">
              {t("proof.ai.kept", { value: formatPercent(accuracy, locale) })}
              <SampleTag window />
            </span>
          }
        />
      </ul>
    </section>
  );
}

function Item({
  title,
  value,
  tag,
  caption,
  extra,
}: {
  title: string;
  /** Undefined when there is nothing to measure yet: the caption says why, never a zero. */
  value?: string;
  tag?: ReactNode;
  caption: string;
  extra?: ReactNode;
}) {
  const titleId = useId();
  return (
    <li
      aria-labelledby={titleId}
      className="flex flex-col gap-0.5 rounded-xl border border-line px-4 pt-3 pb-3.5"
    >
      <span id={titleId} className="text-sm font-medium text-fg">
        {title}
      </span>
      {value !== undefined && (
        <span className="flex items-center gap-2">
          <span className="tabular text-[1.375rem] leading-8 font-semibold tracking-tight text-fg">
            {value}
          </span>
          {tag}
        </span>
      )}
      <span className="text-xs text-fg-muted">{caption}</span>
      {extra && (
        <span className="mt-auto pt-1.5 text-xs text-fg-subtle">{extra}</span>
      )}
    </li>
  );
}
