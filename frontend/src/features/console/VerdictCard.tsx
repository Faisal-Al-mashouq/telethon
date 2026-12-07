"use client";

import { CircleHelp, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { AiTag } from "@/components/domain/AiTag";
import { confidenceLevel } from "@/components/domain/ConfidenceMeter";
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
      className={cn("space-y-4", className)}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 id="verdict-heading" className="text-sm font-medium text-fg-subtle">
          {t("verdict.heading")}
        </h2>
        <AiTag confidence={verdict.confidence} />
        {editor && (
          <span className="flex items-center gap-1.5 text-xs text-fg-subtle">
            <span>{t("verdict.original")}</span>
            <span aria-hidden="true">·</span>
            <span>{t("verdict.edited", { name: l(editor.name) })}</span>
          </span>
        )}
      </div>

      <p className="text-xl font-semibold tracking-tight text-balance wrap-anywhere text-fg">
        {l(verdict.title)}
      </p>

      <dl className="flex flex-wrap items-center gap-x-8 gap-y-2">
        <div className="flex items-center gap-2.5">
          <dt className="text-sm text-fg-subtle">{t("verdict.owner")}</dt>
          <dd>
            <OwnerChip
              owner={verdict.owner}
              aggregatorId={verdict.aggregatorId}
              size="md"
            />
          </dd>
        </div>
      </dl>

      {unknown && (
        <Note icon={<CircleHelp />}>{t("verdict.unknownTitle")}</Note>
      )}
      {low && <Note icon={<TriangleAlert />}>{t("verdict.lowBody")}</Note>}

      <p className="max-w-[64ch] text-base leading-relaxed text-pretty wrap-anywhere text-fg-muted">
        {l(verdict.description)}
      </p>
    </section>
  );
}

function Note({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <p
      data-tone="warning"
      className="flex items-center gap-2 text-sm font-medium text-warning-fg [&_svg]:size-4 [&_svg]:shrink-0"
    >
      {icon}
      {children}
    </p>
  );
}
