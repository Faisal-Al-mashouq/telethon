"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { RelayMark } from "@/components/app/RelayMark";
import { useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";
import type { LaneId, LaneState } from "./lanes";
import type { ArmKey } from "./stageMachine";
import { LAST_STEP, STEPS } from "./steps";

const LANES: readonly LaneId[] = ["sentinel", "relay"];

/**
 * The artboard's top bar (96 px): the product mark, what part of the story this is, nine
 * progress dots and "3/8". The lane dots and the Ready tick show only while the presenter bar is
 * open, so the audience never sees the word "staged".
 */
export function StageTopBar({
  step,
  lanes,
  ready,
  armed,
  resetting,
  autoPlay = false,
}: {
  step: number;
  lanes: Record<LaneId, LaneState>;
  ready: boolean;
  armed: ArmKey | null;
  resetting: boolean;
  /** Auto-play is running (presenter-only note). */
  autoPlay?: boolean;
}) {
  const t = useT("demo");
  const { locale } = useLocale();
  const notice = resetting
    ? t("presenter.resetting")
    : armed === "r"
      ? t("presenter.armReset")
      : "";

  return (
    <header className="flex h-24 items-center gap-8 border-b border-line px-12">
      <span className="flex items-center gap-3 text-[30px] font-semibold">
        <RelayMark className="size-10 text-accent" />
        CaseRelay
      </span>
      <span className="min-w-0 flex-1 truncate py-1 text-[26px] leading-[1.4] text-fg-muted">
        {t(`context.${STEPS[step].context}`)}
      </span>
      <span
        role="status"
        className="text-[24px] font-semibold text-warning-fg empty:hidden"
      >
        {notice}
      </span>
      <ol
        aria-label={t("nav.label")}
        className="flex items-center gap-3"
        data-progress
      >
        {STEPS.map((s, i) => (
          <li
            key={s.id}
            aria-current={i === step ? "step" : undefined}
            className={cn(
              "size-4 rounded-full transition-colors",
              i === step ? "bg-accent" : i < step ? "bg-fg-muted" : "bg-line",
            )}
          />
        ))}
      </ol>
      <span
        className="tabular text-[26px] font-semibold"
        aria-label={t("progress", {
          current: formatNumber(step + 1, locale),
          total: formatNumber(LAST_STEP + 1, locale),
        })}
        dir="ltr"
      >
        {formatNumber(step + 1, locale)}/{formatNumber(LAST_STEP + 1, locale)}
      </span>
      <span
        data-presenter-only
        className="hidden items-center gap-4 rounded-full bg-sunk px-4 py-1.5 text-[22px] in-data-[presenter=open]:flex"
      >
        {LANES.map((id) => (
          <span
            key={id}
            data-lane={id}
            data-mode={lanes[id].mode}
            title={lanes[id].reason}
            className="flex items-center gap-2"
          >
            <span
              aria-hidden
              className={cn(
                "size-3 rounded-full",
                lanes[id].mode === "live" ? "bg-success" : "bg-fg-muted",
              )}
            />
            {t(`presenter.lane.${id}`)} {t(`presenter.mode.${lanes[id].mode}`)}
          </span>
        ))}
        {autoPlay && (
          <span data-autoplay-note className="font-semibold text-accent-fg">
            {t("presenter.autoPlay")}
          </span>
        )}
        <span
          data-ready={ready}
          className={cn(
            "font-semibold",
            ready ? "text-success-fg" : "text-fg-muted",
          )}
        >
          {ready ? t("presenter.ready") : t("presenter.preparing")}
        </span>
      </span>
    </header>
  );
}

/**
 * The caption bar (168 px): the frame's one line, its tangible number at the end side, Back and
 * Next (48 px targets, for a mouse as well as the clicker) and the honesty line.
 */
export function StageCaptionBar({
  caption,
  number,
  canBack,
  canNext,
  onBack,
  onNext,
}: {
  caption: string;
  number: string;
  canBack: boolean;
  canNext: boolean;
  onBack(): void;
  onNext(): void;
}) {
  const t = useT("demo");
  const button =
    "inline-flex h-12 min-w-12 items-center gap-2 rounded-[14px] px-4 text-[22px] font-semibold text-fg-muted transition-colors hover:bg-sunk hover:text-fg disabled:opacity-30 disabled:hover:bg-transparent";
  return (
    <footer className="flex h-[168px] flex-col justify-between border-t border-line px-12 pt-6 pb-4">
      <div className="flex items-baseline gap-10">
        <p
          data-caption
          aria-live="polite"
          className="min-w-0 flex-1 text-[44px] leading-tight font-semibold"
        >
          {caption}
        </p>
        <p
          data-number
          className="tabular shrink-0 text-[40px] leading-tight font-semibold text-accent-fg"
        >
          {number}
        </p>
      </div>
      <div className="flex items-center justify-between gap-6">
        <button
          type="button"
          onClick={onBack}
          disabled={!canBack}
          className={button}
        >
          <ChevronLeft aria-hidden className="size-7 rtl:-scale-x-100" />
          {t("nav.back")}
        </button>
        <span className="text-[22px] text-fg-muted">{t("honesty")}</span>
        <button
          type="button"
          onClick={onNext}
          disabled={!canNext}
          className={button}
        >
          {t("nav.next")}
          <ChevronRight aria-hidden className="size-7 rtl:-scale-x-100" />
        </button>
      </div>
    </footer>
  );
}
