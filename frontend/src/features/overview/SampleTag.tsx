"use client";

import { useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";

/**
 * Marks a figure that comes from the seeded history rather than the live demo. Hollow on
 * purpose: live figures carry no mark, sample ones carry this ring.
 */
export function SampleTag({
  window = false,
  className,
}: {
  /** Name the 30-day window too. */
  window?: boolean;
  className?: string;
}) {
  const t = useT("overview");
  return (
    <span
      title={t("sampleTitle")}
      className={cn(
        "inline-flex h-4 shrink-0 items-center rounded-[5px] px-1 text-[10px] leading-none font-semibold whitespace-nowrap text-fg-muted ring-1 ring-line-strong ring-inset",
        className,
      )}
    >
      {window ? t("sampleWindow") : t("sample")}
    </span>
  );
}
