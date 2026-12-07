"use client";

import { useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { slaRisk } from "@/lib/sla";

/** CaseRelay sends an automatic reminder at each of these shares of the response time. */
export const REMINDER_MARKS = [0.5, 0.75, 0.9] as const;

const fill = {
  ok: "bg-agg",
  warning: "bg-warning",
  critical: "bg-danger",
  breached: "bg-danger",
  stopped: "bg-success",
};

/** How much of the response time is gone, with the reminder points marked. */
export function SlaProgress({
  sentAt,
  dueAt,
  now,
  stoppedAt,
  className,
}: {
  sentAt: number;
  dueAt: number;
  now: number;
  stoppedAt?: number;
  className?: string;
}) {
  const t = useT("aggregator");
  const end = stoppedAt ?? now;
  const span = Math.max(dueAt - sentAt, 1);
  const pct = Math.round(Math.min(Math.max((end - sentAt) / span, 0), 1) * 100);
  const risk = stoppedAt !== undefined ? "stopped" : slaRisk(dueAt, now);
  return (
    <div
      role="progressbar"
      aria-label={t("sla.label")}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      aria-valuetext={`${pct}%`}
      data-risk={risk}
      className={cn("relative h-1.5 w-full rounded-full bg-line", className)}
    >
      <div
        className={cn("absolute inset-y-0 start-0 rounded-full", fill[risk])}
        style={{ width: `${pct}%` }}
      />
      {REMINDER_MARKS.map((mark) => (
        <span
          key={mark}
          aria-hidden="true"
          title={t("sla.reminder", { pct: `${mark * 100}%` })}
          className="absolute -inset-y-0.5 w-px bg-fg-subtle/60"
          style={{ insetInlineStart: `${mark * 100}%` }}
        />
      ))}
    </div>
  );
}
