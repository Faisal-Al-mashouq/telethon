"use client";

import { useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { formatPercent } from "@/lib/format";
import { confidenceLevel } from "./ConfidenceMeter";

const levelStyles = {
  high: "text-fg-muted",
  medium: "text-warning-fg",
  low: "text-danger-fg",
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
        "inline-flex h-5 shrink-0 items-center gap-1 text-xs font-medium",
        levelStyles[level],
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="flex h-4 items-center rounded-[5px] bg-current/10 px-1 text-[10px] font-semibold tracking-wide"
      >
        {t("ai.tag")}
      </span>
      {pct && (
        <span aria-hidden="true" className="tabular">
          {pct}
        </span>
      )}
    </span>
  );
}
