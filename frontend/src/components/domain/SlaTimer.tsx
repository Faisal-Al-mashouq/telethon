"use client";

import { Timer, TimerOff } from "lucide-react";
import { useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { useChangedWhileWatching } from "@/lib/useChangedWhileWatching";
import { formatDuration } from "@/lib/format";
import { slaRisk } from "@/lib/sla";

const riskStyles = {
  ok: "text-fg-muted",
  warning: "text-warning-fg",
  critical: "text-danger-fg",
  breached: "text-danger-fg font-semibold",
};

export interface SlaTimerProps {
  dueAt: number;
  now: number;
  /** With stoppedAt: the timer froze when the fix landed; shows the time it took. */
  startedAt?: number;
  stoppedAt?: number;
  icon?: boolean;
  className?: string;
}

export function SlaTimer({
  dueAt,
  now,
  startedAt,
  stoppedAt,
  icon = false,
  className,
}: SlaTimerProps) {
  const t = useT("common");
  const { locale } = useLocale();
  // The clock stopping is the end of the story; mark it once if it happens on screen.
  const stoppedLive = useChangedWhileWatching(
    stoppedAt !== undefined,
    String(dueAt),
  );

  if (stoppedAt !== undefined) {
    const took = formatDuration(stoppedAt - (startedAt ?? stoppedAt), locale);
    const late = stoppedAt > dueAt;
    return (
      <span
        data-risk={late ? "breached" : "stopped"}
        className={cn(
          "tabular inline-flex items-center gap-1 text-sm",
          late ? "text-danger-fg" : "text-success-fg",
          stoppedLive &&
            "animate-flash rounded-sm [--flash-color:var(--color-success-soft)]",
          className,
        )}
      >
        {icon && <TimerOff aria-hidden="true" className="size-3.5" />}
        {t("sla.stopped", { time: took })}
      </span>
    );
  }

  const risk = slaRisk(dueAt, now);
  const left = dueAt - now;
  const label =
    left >= 0
      ? t("sla.left", { time: formatDuration(left, locale) })
      : t("sla.overdue", { time: formatDuration(-left, locale) });
  return (
    <span
      data-risk={risk}
      className={cn(
        "tabular inline-flex items-center gap-1 text-sm",
        riskStyles[risk],
        className,
      )}
    >
      {icon && <Timer aria-hidden="true" className="size-3.5" />}
      {label}
    </span>
  );
}
