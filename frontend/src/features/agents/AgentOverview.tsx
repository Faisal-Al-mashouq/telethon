"use client";

import type { ReactNode } from "react";
import { AiTag } from "@/components/domain/AiTag";
import { Chip } from "@/components/ui/Chip";
import type { AgentDefinition } from "@/data/agents";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { formatNumber, formatPercent } from "@/lib/format";
import { SampleTag } from "@/features/overview/SampleTag";
import { AgentGlyph } from "./AgentGlyph";
import type { AgentModel } from "./agentModel";
import type { AgentStats } from "./select";

/**
 * The agent's name, model, status and headline numbers. Online only when the backend says it
 * calls a model; without a key L0 is rule-based and L1 scripted, and the page says so. The
 * 30-day figures are seeded history, tagged as sample like the Overview's.
 */
export function AgentOverview({
  agent,
  stats,
  model,
}: {
  agent: AgentDefinition;
  stats: AgentStats;
  /** Undefined while unknown: no status is claimed. */
  model?: AgentModel;
}) {
  const t = useT("agents");
  const l = useL();
  const { locale } = useLocale();
  const n = (v: number) => formatNumber(v, locale);
  const pct = (v: number) => formatPercent(v, locale);

  return (
    <header className="space-y-6">
      <div className="flex items-start gap-4">
        <AgentGlyph agent={agent.id} size="lg" />
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className="text-lg font-semibold text-fg">{l(agent.name)}</h2>
            {typeof model === "string" && (
              <>
                <Chip plain dot tone="success">
                  {t("picker.online")}
                </Chip>
                <span
                  dir="ltr"
                  title={t("overview.model")}
                  className="rounded-sm bg-sunk px-1.5 py-0.5 font-mono text-[11px] text-fg-muted"
                >
                  {`${agent.model} · ${agent.version}`}
                </span>
              </>
            )}
            {model === null && (
              <Chip plain dot tone="neutral">
                {t(`picker.noModel.${agent.id}`)}
              </Chip>
            )}
          </div>
          <p className="max-w-[40rem] text-sm text-fg-muted">{l(agent.role)}</p>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <p className="text-xs text-fg-subtle">{t("overview.period")}</p>
          <SampleTag window />
        </div>
        <dl className="grid grid-cols-3 divide-x divide-line rounded-xl ring-1 ring-line">
          {agent.id === "l0" ? (
            <>
              <Stat label={t("overview.conversations")}>
                {n(stats.l0.conversations)}
              </Stat>
              <Stat label={t("overview.containment")}>
                {pct(stats.l0.containment)}
              </Stat>
              <Stat label={t("overview.handoffs")}>{n(stats.l0.handoffs)}</Stat>
            </>
          ) : (
            <>
              <Stat label={t("overview.verdicts")}>{n(stats.l1.verdicts)}</Stat>
              <Stat label={t("overview.accuracy")}>
                {pct(stats.l1.accuracy)}
              </Stat>
              <Stat
                label={t("overview.confidence")}
                // The figure is the confidence; the tag only marks it as AI.
                tag={stats.l1.confidence !== undefined && <AiTag />}
              >
                {stats.l1.confidence === undefined
                  ? "—"
                  : pct(stats.l1.confidence)}
              </Stat>
            </>
          )}
        </dl>
      </div>
    </header>
  );
}

function Stat({
  label,
  tag,
  children,
}: {
  label: string;
  tag?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1 px-4 py-3">
      <dt className="text-xs text-fg-muted">{label}</dt>
      <dd className="flex items-center gap-2">
        <span className="tabular text-xl font-semibold text-fg">
          {children}
        </span>
        {tag}
      </dd>
    </div>
  );
}
