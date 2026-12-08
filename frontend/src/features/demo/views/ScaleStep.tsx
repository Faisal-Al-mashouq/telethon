"use client";

import { useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";
import {
  OPERATOR_SIZES,
  formatCompact,
  formatMultiple,
  formatSarCompact,
  formatSarPrice,
  AGENT_MINUTE_SAR,
} from "../scaleModel";
import { BigNumber } from "./BigNumber";
import { Eyebrow, LiveRegion, SideRegion } from "./StagePanel";

function Stat({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-[24px] bg-surface p-7 shadow-e1">
      <span className="text-[26px] leading-tight text-fg-muted">{label}</span>
      {children}
      {hint && (
        <span className="text-[24px] leading-tight text-fg-muted">{hint}</span>
      )}
    </div>
  );
}

/**
 * Frame 8: at your scale. One operator size at a time (Next steps 250k → 2M → 8.1M lines, keys 1–3
 * pick one), its figures counting up from the money model's base case, under the bridge from the
 * demo's own 309 of 312. The side column has the faults that never become a call, the payback
 * month and where every number comes from.
 */
export function ScaleStep({
  sizeIndex,
  reveal,
  motion,
  verified,
  affected,
  onPick,
}: {
  sizeIndex: number;
  /** Ms since this size was picked; Infinity once settled. */
  reveal: number;
  motion: boolean;
  /** The demo's own fix, for the bridge line: 309 of 312. */
  verified: number;
  affected: number;
  onPick?: (index: number) => void;
}) {
  const t = useT("demo");
  const { locale } = useLocale();
  const num = (n: number) => formatNumber(n, locale);
  const size = OPERATOR_SIZES[sizeIndex] ?? OPERATOR_SIZES[0];
  const count = (value: number, format: (v: number) => string, cls: string) => (
    <BigNumber
      key={`${size.id}-${cls}`}
      value={value}
      format={format}
      reveal={reveal}
      motion={motion}
      className={cls}
    />
  );
  const compact = (v: number) => formatCompact(v, locale);
  const sar = (v: number) => formatSarCompact(v, locale);

  return (
    <>
      <LiveRegion className="gap-7">
        <p data-bridge className="text-[30px] leading-snug font-semibold">
          {t("steps.scale.bridge", {
            verified: num(verified),
            affected: num(affected),
          })}
        </p>
        <div
          role="group"
          aria-label={t("steps.scale.sizes")}
          className="grid grid-cols-3 gap-3 rounded-[24px] bg-sunk p-2"
        >
          {OPERATOR_SIZES.map((option, i) => {
            const active = i === sizeIndex;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={active}
                onClick={() => onPick?.(i)}
                className={cn(
                  "flex min-h-12 flex-col items-start gap-1 rounded-[18px] px-6 py-3 text-start transition-colors",
                  active
                    ? "bg-surface text-fg shadow-e2"
                    : "text-fg-muted hover:text-fg",
                )}
              >
                <span className="flex w-full items-center justify-between gap-3 text-[28px] font-semibold">
                  {t(`steps.scale.size.${option.id}`)}
                  <kbd
                    aria-hidden
                    className="rounded-[8px] border border-line px-2 font-sans text-[22px] text-fg-muted"
                  >
                    {i + 1}
                  </kbd>
                </span>
                <span className="tabular text-[24px]">
                  {t("steps.scale.lines", {
                    lines: formatCompact(option.lines, locale),
                  })}
                </span>
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] gap-5">
          <Stat label={t("steps.scale.costs")}>
            {count(size.costsCutSar, sar, "text-[120px] text-success-fg")}
          </Stat>
          <Stat label={t("steps.scale.roi")}>
            {count(
              size.roi,
              (v) => formatMultiple(v, locale),
              "text-[120px] text-accent-fg",
            )}
          </Stat>
        </div>
        <div className="grid grid-cols-3 gap-5">
          <Stat label={t("steps.scale.contacts")}>
            {count(size.humanContactsAvoided, compact, "text-[64px]")}
          </Stat>
          <Stat
            label={t("steps.scale.hours")}
            hint={t("steps.scale.fte", {
              fte: formatNumber(size.engineerFteFreed, locale, {
                maximumFractionDigits: 1,
              }),
            })}
          >
            {count(size.engineerHoursFreed, compact, "text-[64px]")}
          </Stat>
          <Stat
            label={t("steps.scale.price")}
            hint={t("steps.scale.priceHint", {
              minute: formatSarPrice(AGENT_MINUTE_SAR, locale),
            })}
          >
            {count(
              size.pricePerLineSar,
              (v) => formatSarPrice(v, locale),
              "text-[64px] text-fg-muted",
            )}
          </Stat>
        </div>
      </LiveRegion>
      <SideRegion className="justify-between gap-8">
        <div className="flex flex-col gap-8">
          <div className="flex flex-col gap-3">
            <Eyebrow className="normal-case">
              {t("steps.scale.faultContacts")}
            </Eyebrow>
            {count(size.faultContactsPrevented, compact, "text-[96px]")}
            <span className="text-[28px] text-fg-muted">
              {t("steps.scale.perYear", { count: "" }).trim()}
            </span>
          </div>
          <p data-payback className="text-[36px] leading-snug font-semibold">
            {size.paybackMonth === null
              ? t("steps.scale.paybackLater")
              : t("steps.scale.payback", { month: num(size.paybackMonth) })}
          </p>
        </div>
        <div className="flex flex-col gap-4">
          <p data-stack className="text-[28px] leading-snug font-semibold">
            {t("steps.scale.stack")}
          </p>
          <p data-source className="text-[22px] leading-snug text-fg-muted">
            {t("steps.scale.source")}
          </p>
        </div>
      </SideRegion>
    </>
  );
}
