"use client";

import { useId, type ReactNode } from "react";
import { AiTag } from "@/components/domain/AiTag";
import { useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { formatDuration, formatNumber, formatPercent } from "@/lib/format";
import { cardSurface } from "./RelayHero";
import { SampleTag } from "./SampleTag";
import type {
  AgentStats,
  SentinelView,
  approvalAudit,
  fixTimes,
} from "./select";

/**
 * What CaseRelay achieved, as four checkable claims under the hero: hours not days, a person
 * approves, found before the call (whenever a Sentinel server is configured) and AI you can
 * check. Every figure is the live demo's; the part that came with the seeded cases says so, and
 * the 30-day record wears the sample tag.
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
  /** Undefined in local mode: three cards, and no word about Sentinel. */
  sentinel?: SentinelView;
}) {
  const t = useT("overview");
  const { locale } = useLocale();
  const headingId = useId();
  const { verdicts, withEvidence, low, avgConfidence, accuracy } = agents.l1;
  const s = sentinel?.status === "live" ? sentinel.summary : undefined;

  const sentinelLine = !sentinel
    ? undefined
    : s && s.approved.count > 0
      ? `${t("proof.person.sentinelApproved", { count: s.approved.count })} · ${t("lane.customers", { count: s.approved.customers })}`
      : s && s.awaiting.count > 0
        ? `${t("proof.person.sentinelAwaiting", { count: s.awaiting.count })} · ${t("lane.customers", { count: s.awaiting.customers })}`
        : t("proof.person.sentinelRule");

  const found = s && !s.idle;
  const beforeCaption = !s
    ? sentinel?.status === "lost"
      ? t("proof.before.lost")
      : t("proof.before.pending")
    : s.idle
      ? t("proof.before.idle")
      : t("proof.before.caption", { count: s.affected });

  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <h2 id={headingId} className="text-sm font-semibold">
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
            <Lines
              lines={[
                [
                  "medianMs" in fixes &&
                    fixes.count > 1 &&
                    t("proof.hours.median", {
                      value: formatDuration(fixes.medianMs, locale),
                    }),
                  fixes.seeded > 0 &&
                    t("proof.hours.seeded", {
                      seeded: fixes.seeded,
                      count: fixes.count,
                    }),
                ]
                  .filter(Boolean)
                  .join(" · "),
                t("proof.hours.before"),
              ]}
            />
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
          extra={
            <Lines
              lines={[
                audit.seeded > 0 &&
                  t("proof.person.seeded", {
                    seeded: audit.seeded,
                    sent: audit.sent,
                  }),
                sentinelLine,
              ]}
            />
          }
        />
        {sentinel && (
          <Item
            title={t("proof.before.title")}
            value={
              found
                ? formatNumber(s.affected, locale)
                : s?.idle
                  ? t("proof.before.watching")
                  : undefined
            }
            caption={beforeCaption}
            extra={
              found
                ? t("proof.before.contacts", { count: s.contacts })
                : undefined
            }
          />
        )}
        <Item
          title={t("proof.ai.title")}
          value={
            verdicts > 0
              ? t("proof.ai.value", { with: withEvidence, verdicts })
              : undefined
          }
          caption={verdicts > 0 ? t("proof.ai.caption") : t("proof.ai.none")}
          extra={
            <span className="flex flex-col gap-1">
              {verdicts > 0 && <span>{t("proof.ai.low", { count: low })}</span>}
              {avgConfidence !== undefined && (
                <span className="inline-flex flex-wrap items-center gap-1.5">
                  <AiTag />
                  {t("proof.ai.confidence", {
                    value: formatPercent(avgConfidence, locale),
                  })}
                </span>
              )}
              <span className="inline-flex flex-wrap items-center gap-1.5">
                {t("proof.ai.kept", {
                  value: formatPercent(accuracy, locale),
                })}
                <SampleTag window />
              </span>
            </span>
          }
        />
      </ul>
    </section>
  );
}

/** Small print under a figure, one claim per line; empty lines are left out. */
function Lines({ lines }: { lines: (string | false | undefined)[] }) {
  const shown = lines.filter((l): l is string => Boolean(l));
  if (shown.length === 0) return null;
  return (
    <span className="flex flex-col gap-1">
      {shown.map((l) => (
        <span key={l}>{l}</span>
      ))}
    </span>
  );
}

function Item({
  title,
  value,
  caption,
  extra,
}: {
  title: string;
  /** Undefined when there is nothing to measure yet: the caption says why, never a zero. */
  value?: string;
  caption: string;
  extra?: ReactNode;
}) {
  const titleId = useId();
  return (
    <li
      aria-labelledby={titleId}
      className={cn(
        "flex flex-col gap-0.5 rounded-xl px-4 pt-3 pb-3.5",
        cardSurface,
      )}
    >
      <span id={titleId} className="text-sm font-medium text-fg">
        {title}
      </span>
      {value !== undefined && (
        <span
          data-figure=""
          className="tabular text-[1.75rem] leading-9 font-semibold tracking-tight text-fg"
        >
          {value}
        </span>
      )}
      <span className="text-xs text-fg-muted">{caption}</span>
      {extra && (
        <span className="mt-auto pt-1.5 text-xs text-fg-muted">{extra}</span>
      )}
    </li>
  );
}
