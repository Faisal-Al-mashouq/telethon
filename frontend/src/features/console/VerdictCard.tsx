"use client";

import { CircleHelp, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { AiTag } from "@/components/domain/AiTag";
import {
  ConfidenceMeter,
  confidenceLevel,
} from "@/components/domain/ConfidenceMeter";
import { OwnerChip } from "@/components/domain/OwnerChip";
import { people } from "@/data/fixtures";
import type { Case } from "@/data/types";
import { useL, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";

/** L1's answer: who owns the fault, how sure it is, and why. */
export function VerdictCard({
  kase,
  className,
}: {
  kase: Case;
  className?: string;
}) {
  const t = useT("console");
  const l = useL();
  const { verdict } = kase;
  const unknown = verdict.owner === "unknown";
  const low = !unknown && confidenceLevel(verdict.confidence) === "low";
  const editor = kase.verdictEditedBy
    ? people[kase.verdictEditedBy]
    : undefined;

  return (
    <section
      aria-labelledby="verdict-heading"
      className={cn(
        "rounded-lg border bg-surface p-5 shadow-e1",
        unknown ? "border-warning-line" : "border-line",
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="verdict-heading" className="text-md font-semibold">
          {t("verdict.heading")}
        </h2>
        <AiTag confidence={verdict.confidence} />
        {editor && (
          <>
            <span className="text-xs text-fg-subtle">
              {t("verdict.original")}
            </span>
            <span aria-hidden="true" className="text-fg-subtle">
              ·
            </span>
            <span className="text-sm text-fg-muted">
              {t("verdict.edited", { name: l(editor.name) })}
            </span>
          </>
        )}
      </div>

      <p className="mt-3 text-lg font-semibold text-balance wrap-anywhere text-fg">
        {l(verdict.title)}
      </p>

      <dl className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2">
        <div className="flex items-center gap-2">
          <dt className="text-sm text-fg-muted">{t("verdict.owner")}</dt>
          <dd>
            <OwnerChip
              owner={verdict.owner}
              aggregatorId={verdict.aggregatorId}
              size="md"
            />
          </dd>
        </div>
        <div className="flex items-center gap-2">
          <dt className="sr-only">{t("verdict.heading")}</dt>
          <dd>
            <ConfidenceMeter value={verdict.confidence} />
          </dd>
        </div>
      </dl>

      {unknown && (
        <Callout
          tone="warning"
          icon={<CircleHelp />}
          title={t("verdict.unknownTitle")}
        >
          {t("verdict.unknownBody")}
        </Callout>
      )}
      {low && (
        <Callout
          tone="warning"
          icon={<TriangleAlert />}
          title={t("verdict.lowTitle")}
        >
          {t("verdict.lowBody")}
        </Callout>
      )}

      <p className="mt-4 max-w-[68ch] text-base text-pretty wrap-anywhere text-fg-muted">
        {l(verdict.description)}
      </p>
    </section>
  );
}

function Callout({
  tone,
  icon,
  title,
  children,
}: {
  tone: "warning";
  icon: ReactNode;
  title?: string;
  children: ReactNode;
}) {
  return (
    <div
      data-tone={tone}
      className="mt-4 flex gap-3 rounded-md border border-warning-line bg-warning-soft px-3 py-2.5 [&_svg]:mt-0.5 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-warning-fg"
    >
      {icon}
      <div className="space-y-0.5">
        {title && (
          <p className="text-base font-semibold text-warning-fg">{title}</p>
        )}
        <p className="text-base text-fg">{children}</p>
      </div>
    </div>
  );
}
