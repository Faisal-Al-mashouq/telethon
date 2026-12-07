"use client";

import { Check } from "lucide-react";
import { useId } from "react";
import type { TrackerStatus } from "@/data/selectors";
import type { Locale } from "@/data/types";
import { useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";

const steps: TrackerStatus[] = [
  "received",
  "diagnosing",
  "with_provider",
  "fixed",
];

/** Where the customer's case stands, in four plain steps. No case or order ID. */
export function StatusTracker({
  status,
  language,
}: {
  status: TrackerStatus;
  /** The language updates are sent in: the one the customer wrote or spoke. */
  language: Locale;
}) {
  const t = useT("chat");
  const headingId = useId();
  const current = steps.indexOf(status);
  const fixed = status === "fixed";

  return (
    <section
      aria-labelledby={headingId}
      className="rounded-lg border border-line bg-surface p-3 shadow-e1"
    >
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 id={headingId} className="text-md font-semibold">
          {t("tracker.heading")}
        </h2>
        <p className="text-sm text-fg-muted">
          {t("tracker.updates", { language: t(`language.${language}`) })}
        </p>
      </div>
      <ol className="flex flex-col">
        {steps.map((step, i) => {
          const state =
            i < current || (fixed && i === current)
              ? "done"
              : i === current
                ? "current"
                : "upcoming";
          const last = i === steps.length - 1;
          return (
            <li
              key={step}
              aria-current={i === current ? "step" : undefined}
              className="relative flex gap-3 pb-3 last:pb-0"
            >
              {!last && (
                <span
                  aria-hidden
                  className={cn(
                    "absolute start-[0.6875rem] top-6 bottom-0 w-0.5 rounded-full",
                    i < current ? "bg-success" : "bg-line",
                  )}
                />
              )}
              <span
                aria-hidden
                className={cn(
                  "relative z-10 grid size-6 shrink-0 place-items-center rounded-full border-2",
                  state === "done" && "border-success bg-success text-white",
                  state === "current" && "border-accent bg-accent-soft",
                  state === "upcoming" && "border-line-strong bg-surface",
                )}
              >
                {state === "done" && (
                  <Check className="size-3.5" strokeWidth={3} />
                )}
                {state === "current" && (
                  <span className="size-2 rounded-full bg-accent" />
                )}
              </span>
              <div className="min-w-0 pt-0.5">
                <p
                  data-label
                  className={cn(
                    "text-base font-medium",
                    state === "upcoming" ? "text-fg-subtle" : "text-fg",
                    state === "current" && "font-semibold",
                  )}
                >
                  {t(`tracker.steps.${step}`)}
                </p>
                <span className="sr-only">, {t(`tracker.state.${state}`)}</span>
                {i === current && (
                  <p className="text-sm text-fg-muted">
                    {t(`tracker.detail.${step}`)}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
