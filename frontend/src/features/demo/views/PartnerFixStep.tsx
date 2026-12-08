"use client";

import { Bot, CheckCircle2, Clock, Plug } from "lucide-react";
import { PhoneFrame } from "@/components/app/PhoneFrame";
import type { TrackerStatus } from "@/data/selectors";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { formatClock, formatDuration } from "@/lib/format";
import { aggregatorName, formatSeconds, personName } from "../format";
import type { RelayView } from "../stagedRelay";
import { STAGE_PHONE_ZOOM } from "./ChatStep";
import { Eyebrow, LiveRegion, SideRegion } from "./StagePanel";
import { StagePhoneChat } from "./StagePhoneChat";

/** Nova's agent, as the fixtures name it. */
export const PARTNER_AGENT = "nova-agent";

/** Where Hana's tracker stands: fixed once Nova posts the fix, with the provider once she's told. */
export function trackerStatus(relay: RelayView): TrackerStatus {
  if (relay.partner.status === "fixed") return "fixed";
  if (relay.updates.some((u) => u.kind === "ack")) return "with_provider";
  return "diagnosing";
}

/**
 * Frame 7: the partner fixes it and the customer is told. Nova's queue card with its SLA timer
 * and Nova Assist's steps over MCP as they land, then "Fixed in 17 s"; beside it Hana's phone
 * gets the two Arabic updates and her tracker reaches تم الإصلاح.
 */
export function PartnerFixStep({
  relay,
  now,
}: {
  relay: RelayView;
  now: number;
}) {
  const t = useT("demo");
  const l = useL();
  const tc = useT("common");
  const { locale } = useLocale();
  const owner = aggregatorName(relay.verdict.ownerAggregatorId, locale);
  const agent = personName(PARTNER_AGENT, locale);
  const { partner } = relay;
  const fixed = partner.fixedInMs !== undefined;

  return (
    <>
      <LiveRegion className="justify-center gap-8">
        <div className="flex items-center justify-between gap-6">
          <Eyebrow>{t("steps.partner.queue", { owner })}</Eyebrow>
          <span className="inline-flex items-center gap-3 rounded-full border border-agg-line bg-agg-soft px-5 py-1.5 text-[24px] font-semibold text-agg-fg">
            <Plug aria-hidden className="size-6" />
            {t("steps.partner.agent", { agent })}
          </span>
        </div>
        <section className="flex flex-col gap-6 rounded-[32px] bg-surface p-10 shadow-frame">
          <div className="flex items-start justify-between gap-6">
            <p className="min-w-0 flex-1 text-[32px] leading-snug font-semibold">
              {l(relay.verdict.title)}
            </p>
            <span className="shrink-0 rounded-full bg-sunk px-5 py-1.5 text-[26px] font-semibold">
              {t("steps.partner.customers", { count: relay.customers })}
            </span>
          </div>
          {partner.slaDueAt !== undefined && !fixed && (
            <p
              data-sla
              className="flex items-center gap-3 text-[26px] text-fg-muted"
            >
              <Clock aria-hidden className="size-7" />
              <span className="tabular">
                {t("steps.partner.sla", {
                  time: formatDuration(
                    Math.max(0, partner.slaDueAt - now),
                    locale,
                  ),
                })}
              </span>
            </p>
          )}
          <ol className="flex flex-col gap-5" data-agent-steps>
            {partner.steps.map((step) => (
              <li
                key={step.id}
                data-kind={step.kind}
                className="flex items-start gap-5 motion-safe:animate-enter"
              >
                <span
                  aria-hidden
                  className={cn(
                    "grid size-12 shrink-0 place-items-center rounded-full",
                    step.kind === "fix"
                      ? "bg-success text-white"
                      : "bg-agg-soft text-agg-fg",
                  )}
                >
                  {step.kind === "fix" ? (
                    <CheckCircle2 className="size-7" />
                  ) : (
                    <Bot className="size-7" />
                  )}
                </span>
                <span className="min-w-0 flex-1 text-[28px] leading-snug">
                  {l(step.body)}
                </span>
                <span
                  dir="ltr"
                  className="tabular shrink-0 text-[22px] text-fg-muted"
                >
                  {formatClock(step.at, locale)}
                </span>
              </li>
            ))}
            {partner.steps.length === 0 && (
              <li className="text-[28px] text-fg-muted">
                {t("steps.partner.waiting", { agent })}
              </li>
            )}
          </ol>
        </section>
        <p
          data-fixed-in
          aria-hidden={!fixed}
          className={cn(
            "tabular text-[88px] leading-none font-semibold text-success-fg transition-opacity duration-500",
            fixed ? "opacity-100" : "opacity-0",
          )}
        >
          {t("steps.partner.fixedIn", {
            seconds: formatSeconds(partner.fixedInMs ?? 0, locale),
          })}
        </p>
      </LiveRegion>
      <SideRegion className="items-center">
        <PhoneFrame
          frameFrom="always"
          caption={tc("phone.caption")}
          className="[--phone-h:740px] [&>p]:text-[22px] [&>p]:leading-[1.3]"
        >
          <StagePhoneChat
            reveal={Infinity}
            updates={relay.updates}
            status={trackerStatus(relay)}
            zoom={STAGE_PHONE_ZOOM}
          />
        </PhoneFrame>
      </SideRegion>
    </>
  );
}
