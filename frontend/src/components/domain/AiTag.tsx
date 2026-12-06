"use client";

import { useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { formatPercent } from "@/lib/format";
import { confidenceLevel } from "./ConfidenceMeter";

const levelStyles = {
  high: "border-accent-line text-accent-fg",
  medium: "border-warning-line text-warning-fg",
  low: "border-danger-line text-danger-fg",
};

/** Marks text an AI wrote, with its confidence. Every AI output carries one. */
export function AiTag({
  confidence,
  className,
}: {
  confidence?: number;
  className?: string;
}) {
  const t = useT("common");
  const { locale } = useLocale();
  const level = confidence === undefined ? "high" : confidenceLevel(confidence);
  const pct =
    confidence === undefined ? undefined : formatPercent(confidence, locale);
  const label = pct
    ? `${t("ai.tagLabel")}, ${t("ai.confidence", { value: pct })}`
    : t("ai.tagLabel");
  return (
    <span
      role="img"
      aria-label={label}
      data-level={level}
      className={cn(
        "inline-flex h-5 shrink-0 items-stretch overflow-hidden rounded-sm border bg-surface text-xs font-semibold",
        levelStyles[level],
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="flex items-center bg-current/10 px-1.5 tracking-wide"
      >
        <span className="text-current">{t("ai.tag")}</span>
      </span>
      {pct && (
        <span aria-hidden="true" className="tabular flex items-center px-1.5">
          {pct}
        </span>
      )}
    </span>
  );
}
