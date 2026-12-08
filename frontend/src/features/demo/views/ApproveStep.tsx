"use client";

import { BadgeCheck, Users } from "lucide-react";
import { CURRENT_REVIEWER } from "@/data/fixtures";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { formatClock, formatNumber } from "@/lib/format";
import { aggregatorName, formatConfidence, personName } from "../format";
import type { RelayView } from "../stagedRelay";
import { OwnerTag } from "./DetectStep";
import { Eyebrow, Figure, LiveRegion, SideRegion } from "./StagePanel";

/**
 * Frame 6: L2 approves. The decision card at console scale, with the A key cap: the first A arms
 * ("Press A again"), the second approves; then the stamp with Layla's name and the time. If L1
 * hasn't finished yet the approval waits for it and says so.
 */
export function ApproveStep({
  relay,
  armed,
  queued,
}: {
  relay: RelayView;
  /** The first A was pressed: one more approves. */
  armed: boolean;
  /** Approved before L1 finished: it lands the moment the case is reviewable. */
  queued: boolean;
}) {
  const t = useT("demo");
  const l = useL();
  const { locale } = useLocale();
  const num = (n: number) => formatNumber(n, locale);
  const owner = relay.verdict.ownerAggregatorId;
  const approved = relay.approval.state === "approved";
  const by = relay.approval.by ?? CURRENT_REVIEWER;

  return (
    <>
      <LiveRegion className="justify-center gap-10">
        <Eyebrow>{t("steps.approve.title")}</Eyebrow>
        <section className="flex flex-col gap-8 rounded-[32px] bg-surface p-10 shadow-frame">
          <div className="flex items-start gap-8">
            <span className="tabular text-[72px] leading-none font-semibold text-accent-fg">
              {formatConfidence(relay.verdict.confidence, locale)}
            </span>
            <p className="min-w-0 flex-1 text-[36px] leading-snug font-semibold">
              {l(relay.verdict.title)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <OwnerTag aggregatorId={owner} />
            <span className="inline-flex items-center gap-3 rounded-full bg-sunk px-5 py-1.5 text-[28px] font-semibold">
              <Users aria-hidden className="size-7" />
              {t("steps.approve.customers", { count: relay.customers })}
            </span>
          </div>
          {approved ? (
            <div
              data-stamp
              className="flex items-center gap-6 rounded-[24px] border-2 border-success-line bg-success-soft px-8 py-6 motion-safe:animate-enter"
            >
              <BadgeCheck
                aria-hidden
                className="size-14 shrink-0 text-success-fg"
              />
              <div className="flex flex-col gap-1">
                <span className="text-[36px] font-semibold text-success-fg">
                  {t("steps.approve.stamp", {
                    owner: aggregatorName(owner, locale),
                  })}
                </span>
                <span className="text-[26px] text-fg-muted">
                  {t("steps.approve.by", {
                    name: personName(by, locale),
                    time:
                      relay.approval.at === undefined
                        ? ""
                        : formatClock(relay.approval.at, locale),
                  })}
                </span>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-8">
              <span
                data-approve
                data-armed={armed}
                className={cn(
                  "inline-flex h-24 items-center gap-6 rounded-[22px] px-10 text-[36px] font-semibold transition-[background-color,box-shadow] duration-200",
                  armed || queued
                    ? "bg-accent text-on-accent shadow-none ring-8 ring-accent-soft"
                    : "bg-accent text-on-accent shadow-e2",
                )}
              >
                <kbd
                  aria-hidden
                  className="grid size-16 place-items-center rounded-[14px] border-2 border-white/60 bg-white/15 font-sans text-[36px]"
                >
                  A
                </kbd>
                {t("steps.approve.approve")}
              </span>
              <span
                role="status"
                className="text-[30px] font-semibold text-accent-fg"
              >
                {queued
                  ? t("steps.approve.queued")
                  : armed
                    ? t("steps.approve.armed")
                    : ""}
              </span>
            </div>
          )}
        </section>
      </LiveRegion>
      <SideRegion className="gap-10">
        <Figure value={num(1)} label={t("steps.approve.panel")} tone="accent" />
        <span aria-hidden className="text-[72px] leading-none text-fg-muted">
          ↓
        </span>
        <Figure
          value={num(relay.customers)}
          label={t("steps.approve.panelTold", { count: relay.customers })}
          tone={approved ? "success" : "fg"}
        />
      </SideRegion>
    </>
  );
}
