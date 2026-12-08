"use client";

import { useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";
import { progress } from "./select";
import type { Remediation } from "./types";

const segments = [
  ["verified", "bg-success"],
  ["escalated", "bg-warning"],
  ["verifying", "bg-accent/45"],
] as const;

/** Verified, to a person, and still checking, filling from the logical start; the rest waits. */
export function FixProgressBar({
  remediation,
  size = "md",
}: {
  remediation: Remediation;
  size?: "sm" | "md";
}) {
  const t = useT("sentinel");
  const { locale } = useLocale();
  const p = progress(remediation);
  const total = Math.max(p.total, 1);
  const text = [
    t("remediation.progress.verified", { count: p.verified }),
    p.escalated > 0 &&
      t("remediation.progress.escalated", { count: p.escalated }),
    p.verifying > 0 &&
      t("remediation.progress.verifying", { count: p.verifying }),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div
      role="progressbar"
      aria-label={t("remediation.progress.label")}
      aria-valuemin={0}
      aria-valuemax={p.total}
      aria-valuenow={p.done}
      aria-valuetext={text}
      title={t("remediation.progress.summary", {
        done: formatNumber(p.done, locale),
        total: formatNumber(p.total, locale),
      })}
      className={cn(
        "flex w-full overflow-hidden rounded-full bg-sunk",
        size === "sm" ? "h-1" : "h-2.5",
      )}
    >
      {segments.map(([key, fill]) =>
        p[key] > 0 ? (
          <div
            key={key}
            data-segment={key}
            className={cn(
              "h-full transition-[width] duration-500 ease-out motion-reduce:transition-none",
              fill,
            )}
            style={{ width: `${(p[key] / total) * 100}%` }}
          />
        ) : null,
      )}
    </div>
  );
}
