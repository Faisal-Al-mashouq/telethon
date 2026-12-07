"use client";

import { useT } from "@/i18n/I18nProvider";
import { ToolCallRow } from "./InvestigatingSteps";
import type { L1Run } from "./l1Run";

/**
 * Under L1's verdict: the checks it ran to get there, collapsed, with the ones its verdict cites
 * marked. When a live model's own verdict differs from the case's, it says so; the reviewer decides.
 */
export function L1Checks({ run }: { run: L1Run }) {
  const t = useT("console");
  const { verdict } = run;
  if (!verdict) return null;
  const cited = new Set(verdict.evidence);
  return (
    <details className="group rounded-lg border border-line bg-surface p-4">
      <summary className="flex cursor-pointer items-center gap-3 text-sm font-medium">
        {t("checks.heading")}
        <span className="tabular ms-auto text-xs font-normal text-fg-subtle">
          {t("investigating.checks", { count: run.calls.length })}
        </span>
      </summary>
      {!verdict.matchesCase && (
        <p className="mt-3 text-sm text-fg-muted">
          {t("checks.differs", {
            owner: t(`checks.owner.${verdict.owner}`),
            confidence: Math.round(verdict.confidence * 100),
          })}
        </p>
      )}
      <ol className="mt-3 space-y-0.5">
        {run.calls.map((call) => (
          <ToolCallRow
            key={call.id}
            caseId={run.caseId}
            call={call}
            cited={cited.has(call.ref)}
          />
        ))}
      </ol>
    </details>
  );
}
