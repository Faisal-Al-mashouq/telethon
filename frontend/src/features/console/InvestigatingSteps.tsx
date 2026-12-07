"use client";

import { Check } from "lucide-react";
import { AiTag } from "@/components/domain/AiTag";
import { investigationProgress } from "@/data/selectors";
import type { Case } from "@/data/types";
import { useL, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { useChangedWhileWatching } from "@/lib/useChangedWhileWatching";
import { type L1Run, type L1ToolCall, visibleCalls } from "./l1Run";

type StepState = "done" | "running" | "waiting";

/**
 * L1's live investigation: each step ticks over as the agent finishes it. With L1's run from the
 * backend, the steps are its actual tool calls, each shown once the engine's clock reaches it.
 */
export function InvestigatingSteps({
  kase,
  now,
  run,
}: {
  kase: Case;
  now: number;
  run?: L1Run;
}) {
  const t = useT("console");
  const l = useL();
  const { steps, completed, elapsed } = investigationProgress(kase, now);
  const calls = run ? visibleCalls(run, elapsed * 1000) : [];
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
          {run
            ? t("investigating.checks", { count: calls.length })
            : t("investigating.progress", {
                done: completed,
                total: steps.length,
              })}
        </span>
      </div>
      <p className="mt-1 text-base text-fg-muted">{t("investigating.body")}</p>
      {run?.mode === "model" && run.model && (
        <p className="mt-1 text-xs text-fg-subtle">
          {t("investigating.live", { model: run.model })}
        </p>
      )}
      <ol className="mt-4 space-y-0.5">
        {run ? (
          <>
            {calls.map((call) => (
              <ToolCallRow key={call.id} caseId={kase.id} call={call} />
            ))}
            <ThinkingRow label={t("investigating.thinking")} />
          </>
        ) : (
          steps.map((step, i) => (
            <StepRow
              key={step.at}
              caseId={kase.id}
              label={l(step.label)}
              at={step.at}
              state={
                i < completed ? "done" : i === completed ? "running" : "waiting"
              }
            />
          ))
        )}
      </ol>
    </section>
  );
}

/** A tool's arguments as `key=value`, the way an engineer would read them. */
export function formatArgs(args: L1ToolCall["args"]): string {
  return Object.entries(args)
    .map(([k, v]) => `${k}=${v}`)
    .join(" ");
}

/** One tool call: the tool and its arguments, what it found, and when. */
export function ToolCallRow({
  caseId,
  call,
  cited = false,
}: {
  caseId: string;
  call: L1ToolCall;
  /** The verdict cites what this call found. */
  cited?: boolean;
}) {
  const t = useT("console");
  const ticked = useChangedWhileWatching("done", `${caseId}:${call.id}`);
  return (
    <li
      data-state="done"
      className="flex items-start gap-3 rounded-md px-2 py-1.5"
    >
      <span className="mt-0.5">
        <StepIcon state="done" animate={ticked} />
      </span>
      <span className="min-w-0 flex-1" dir="ltr">
        <span className="flex min-w-0 items-baseline gap-2">
          <span className="shrink-0 font-mono text-sm font-medium text-fg">
            {call.tool}
          </span>
          <span className="truncate font-mono text-xs text-fg-subtle">
            {formatArgs(call.args)}
          </span>
          {cited && (
            <span className="ms-auto shrink-0 rounded-sm bg-accent-soft px-1.5 text-xs font-medium text-fg">
              {t("checks.cited")}
            </span>
          )}
        </span>
        <span
          title={call.finding}
          className={cn(
            "block truncate text-sm",
            call.error ? "text-danger" : "text-fg-muted",
          )}
        >
          {call.finding}
        </span>
      </span>
      <span className="sr-only">{t("investigating.done")}</span>
      <span
        aria-hidden="true"
        className="tabular mt-0.5 text-xs text-fg-subtle"
      >
        +{(call.atMs / 1000).toFixed(1)}s
      </span>
    </li>
  );
}

function ThinkingRow({ label }: { label: string }) {
  const t = useT("console");
  return (
    <li
      data-state="running"
      className="flex items-center gap-3 rounded-md bg-accent-soft px-2 py-1.5"
    >
      <StepIcon state="running" animate={false} />
      <span className="min-w-0 flex-1 text-base font-medium text-fg">
        {label}
      </span>
      <span className="sr-only">{t("investigating.running")}</span>
    </li>
  );
}

function StepRow({
  caseId,
  label,
  at,
  state,
}: {
  caseId: string;
  label: string;
  at: number;
  state: StepState;
}) {
  const t = useT("console");
  // Steps already done when the reviewer arrives sit still; one finishing on screen ticks over.
  const ticked = useChangedWhileWatching(state, `${caseId}:${at}`);
  return (
    <li
      data-state={state}
      className={cn(
        "flex items-center gap-3 rounded-md px-2 py-1.5",
        state === "running" && "bg-accent-soft",
      )}
    >
      <StepIcon state={state} animate={ticked && state === "done"} />
      <span
        className={cn(
          "min-w-0 flex-1 text-base",
          state === "waiting" ? "text-fg-subtle" : "text-fg",
          state === "running" && "font-medium",
        )}
      >
        {label}
      </span>
      <span className="sr-only">{t(`investigating.${state}`)}</span>
      <span aria-hidden="true" className="tabular text-xs text-fg-subtle">
        +{at}s
      </span>
    </li>
  );
}

function StepIcon({ state, animate }: { state: StepState; animate: boolean }) {
  if (state === "done") {
    return (
      <span
        aria-hidden="true"
        className={cn(
          "grid size-5 shrink-0 place-items-center rounded-full bg-accent text-on-accent",
          animate && "animate-tick",
        )}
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
