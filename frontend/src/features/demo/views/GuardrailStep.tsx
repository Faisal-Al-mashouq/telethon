"use client";

import { Check, ShieldCheck, Users } from "lucide-react";
import { CURRENT_REVIEWER } from "@/data/fixtures";
import { useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";
import { aggregatorName, personName, personRole } from "../format";
import type { IncidentView } from "../stagedSentinel";
import { Eyebrow, LiveRegion, SideRegion } from "./StagePanel";

const RULES = ["person", "verified", "killSwitch", "privacy"] as const;

/**
 * Frame 2: why a person approves this one. The 312 against the 200 cap, the reasons as the policy
 * names them, and Layla's approval card; the Next press is her click (the button shows pressed).
 */
export function GuardrailStep({
  incident,
  pressed,
}: {
  incident: IncidentView | undefined;
  /** The presenter pressed Next: the approval is on its way. */
  pressed: boolean;
}) {
  const t = useT("demo");
  const { locale } = useLocale();
  const count = incident?.count ?? 0;
  const cap = incident?.cap ?? 200;
  const scaleMax = Math.max(count, cap) * 1.15;
  const owner = aggregatorName(incident?.ownerAggregatorId ?? "nova", locale);
  const reasons = incident?.approvalReasons ?? [];
  const chips = [
    ...(reasons.includes("blast_radius")
      ? [t("steps.guardrail.overCap", { cap })]
      : []),
    ...(reasons.includes("partner_system")
      ? [t("steps.guardrail.runsOn", { owner }), t("steps.guardrail.partner")]
      : []),
  ];
  const num = (n: number) => formatNumber(n, locale);
  const approved =
    pressed ||
    (incident !== undefined &&
      incident.remediation.state !== "awaiting_approval");

  return (
    <>
      <LiveRegion className="justify-center gap-12">
        <section className="flex flex-col gap-5">
          <div className="flex items-baseline gap-5">
            <span className="tabular text-[120px] leading-none font-semibold text-danger-fg">
              {num(count)}
            </span>
            <span className="tabular text-[72px] leading-none font-semibold text-fg-muted">
              &gt;
            </span>
            <span className="tabular text-[72px] leading-none font-semibold text-fg-muted">
              {num(cap)}
            </span>
          </div>
          <div className="relative h-12">
            <span
              data-cap-label
              className="absolute bottom-1 -translate-x-1/2 text-[28px] font-semibold whitespace-nowrap text-fg rtl:translate-x-1/2"
              style={{ insetInlineStart: `${(cap / scaleMax) * 100}%` }}
            >
              {t("steps.guardrail.cap", { cap: num(cap) })}
            </span>
          </div>
          <div
            role="img"
            aria-label={t("steps.guardrail.number", { count, cap })}
            className="relative h-16 rounded-full bg-sunk"
          >
            <div
              className="h-full rounded-full bg-danger"
              style={{ width: `${(count / scaleMax) * 100}%` }}
            />
            <div
              data-cap
              className="absolute -top-3 -bottom-3 w-1.5 rounded-full bg-ink"
              style={{ insetInlineStart: `${(cap / scaleMax) * 100}%` }}
            />
          </div>
          <span className="text-[24px] text-fg-muted">
            {t("steps.guardrail.customers", { count })}
          </span>
        </section>
        <ul className="flex flex-wrap gap-4">
          {chips.map((chip) => (
            <li
              key={chip}
              className="rounded-full border border-warning-line bg-warning-soft px-6 py-2 text-[26px] font-semibold text-warning-fg"
            >
              {chip}
            </li>
          ))}
        </ul>
        <section className="flex items-center gap-8 rounded-[28px] bg-surface p-8 shadow-frame">
          <span
            aria-hidden
            className="grid size-24 shrink-0 place-items-center rounded-full bg-accent-soft text-[36px] font-semibold text-accent-fg"
          >
            {personName(CURRENT_REVIEWER, "en")
              .split(" ")
              .map((w) => w[0])
              .join("")
              .slice(0, 2)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[36px] font-semibold">
              {personName(CURRENT_REVIEWER, locale)}
            </p>
            <p className="text-[26px] text-fg-muted">
              {personRole(CURRENT_REVIEWER, locale)}
            </p>
          </div>
          <span
            data-approve
            data-pressed={approved}
            className={cn(
              "inline-flex h-20 items-center gap-3 rounded-[18px] px-9 text-[32px] font-semibold transition-[background-color,transform,box-shadow] duration-200",
              approved
                ? "scale-[0.97] bg-success text-white shadow-none"
                : "bg-accent text-on-accent shadow-e2",
            )}
          >
            {approved ? (
              <Check aria-hidden className="size-9" strokeWidth={3} />
            ) : (
              <Users aria-hidden className="size-9" />
            )}
            {approved
              ? t("steps.guardrail.approved")
              : t("steps.guardrail.approve", { count: num(count) })}
          </span>
        </section>
      </LiveRegion>
      <SideRegion>
        <Eyebrow>{t("steps.guardrail.title")}</Eyebrow>
        <ul className="flex flex-col gap-6">
          {RULES.map((rule) => (
            <li key={rule} className="flex items-start gap-5">
              <ShieldCheck
                aria-hidden
                className="mt-1 size-10 shrink-0 text-success-fg"
              />
              <span className="text-[30px] leading-snug">
                {t(`steps.guardrail.rules.${rule}`)}
              </span>
            </li>
          ))}
        </ul>
      </SideRegion>
    </>
  );
}
