"use client";

import { useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { formatPercent, percentPoints } from "@/lib/format";

export type ConfidenceLevel = "high" | "medium" | "low";

/** Below 60% a reviewer should treat the verdict as a lead, not an answer. */
export function confidenceLevel(value: number): ConfidenceLevel {
  if (value < 0.6) return "low";
  if (value < 0.8) return "medium";
  return "high";
}

const fill: Record<ConfidenceLevel, string> = {
  high: "bg-accent",
  medium: "bg-warning",
  low: "bg-danger",
};

const text: Record<ConfidenceLevel, string> = {
  high: "text-fg",
  medium: "text-warning-fg",
  low: "text-danger-fg",
};

export function ConfidenceMeter({
  value,
  className,
}: {
  value: number;
  className?: string;
}) {
  const t = useT("common");
  const { locale } = useLocale();
  const level = confidenceLevel(value);
  const pct = percentPoints(value);
  return (
    <div
      className={cn("flex items-center gap-2", className)}
      data-level={level}
    >
      <div
        role="meter"
        aria-label={t("ai.confidenceLabel")}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-valuetext={formatPercent(value, locale)}
        className="relative h-1.5 w-20 overflow-hidden rounded-full bg-line"
      >
        <div
          className={cn("absolute inset-y-0 start-0 rounded-full", fill[level])}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className={cn("tabular text-sm font-semibold", text[level])}>
        {formatPercent(value, locale)}
      </span>
      {level === "low" && (
        <span className="text-sm text-danger-fg">{t("ai.low")}</span>
      )}
    </div>
  );
}
