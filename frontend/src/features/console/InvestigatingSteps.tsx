"use client";

import { Check } from "lucide-react";
import { AiTag } from "@/components/domain/AiTag";
import { investigationProgress } from "@/data/selectors";
import type { Case } from "@/data/types";
import { useL, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";

type StepState = "done" | "running" | "waiting";

/** L1's live investigation: each step ticks over as the agent finishes it. */
export function InvestigatingSteps({ kase, now }: { kase: Case; now: number }) {
  const t = useT("console");
  const l = useL();
  const { steps, completed } = investigationProgress(kase, now);
  return (
    <section
      aria-labelledby="l1-steps"
      className="rounded-lg border border-line bg-surface p-5 shadow-e1"
    >
      <div className="flex items-center gap-2">
        <h2 id="l1-steps" className="text-md font-semibold">
          {t("investigating.heading")}
        </h2>
        <AiTag />
        <span
          aria-live="polite"
          className="tabular ms-auto text-sm text-fg-muted"
        >
          {t("investigating.progress", {
            done: completed,
            total: steps.length,
          })}
        </span>
      </div>
      <p className="mt-1 text-base text-fg-muted">{t("investigating.body")}</p>
      <ol className="mt-4 space-y-0.5">
        {steps.map((step, i) => {
          const state: StepState =
            i < completed ? "done" : i === completed ? "running" : "waiting";
          return (
            <li
              key={step.at}
              data-state={state}
              className={cn(
                "flex items-center gap-3 rounded-md px-2 py-1.5 transition-colors duration-300",
                state === "running" && "bg-accent-soft",
              )}
            >
              <StepIcon state={state} />
              <span
                className={cn(
                  "min-w-0 flex-1 text-base",
                  state === "waiting" ? "text-fg-subtle" : "text-fg",
                  state === "running" && "font-medium",
                )}
              >
                {l(step.label)}
              </span>
              <span className="sr-only">{t(`investigating.${state}`)}</span>
              <span
                aria-hidden="true"
                className="tabular text-xs text-fg-subtle"
              >
                +{step.at}s
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function StepIcon({ state }: { state: StepState }) {
  if (state === "done") {
    return (
      <span
        aria-hidden="true"
        className="grid size-5 shrink-0 place-items-center rounded-full bg-accent text-white"
      >
        <Check className="size-3" strokeWidth={3} />
      </span>
    );
  }
  if (state === "running") {
    return (
      <span
        aria-hidden="true"
        className="size-5 shrink-0 animate-spin rounded-full border-2 border-accent-line border-t-accent motion-reduce:animate-none"
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className="size-5 shrink-0 rounded-full border-2 border-dashed border-line-strong"
    />
  );
}
