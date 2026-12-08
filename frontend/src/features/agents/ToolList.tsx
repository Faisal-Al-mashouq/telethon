"use client";

import { Lock, PlugZap } from "lucide-react";
import { useId } from "react";
import { Chip } from "@/components/ui/Chip";
import type { AgentDefinition, AgentTool } from "@/data/agents";
import { useL, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";

/**
 * The agent's tools, each marked by how it really runs: a tool L1 calls (with a model, or in its
 * scripted run when there's no key), a step the chat runs in its own code, or one that isn't
 * built yet. Read-only: nothing in an investigation reads an on/off switch, so none is offered.
 * The planned tools sit in their own group under the built ones, which the tab counts.
 */
export function ToolList({ agent }: { agent: AgentDefinition }) {
  const t = useT("agents");
  const plannedId = useId();
  const built = agent.tools.filter((tool) => tool.wiring !== "planned");
  const planned = agent.tools.filter((tool) => tool.wiring === "planned");
  const list =
    "divide-y divide-line overflow-hidden rounded-xl ring-1 ring-line";

  return (
    <div className="space-y-4">
      <p className="text-sm text-fg-muted">{t(`tools.caption.${agent.id}`)}</p>
      <ul aria-label={t("tools.groups.built")} className={list}>
        {built.map((tool) => (
          <ToolRow key={tool.id} tool={tool} />
        ))}
      </ul>
      {agent.id === "l1" && (
        <p className="flex items-center gap-2 text-sm text-fg-muted">
          <PlugZap
            aria-hidden="true"
            className="size-3.5 text-agg-fg"
            strokeWidth={1.75}
          />
          {t("tools.partner")}
        </p>
      )}
      {planned.length > 0 && (
        <div className="space-y-2 pt-2">
          <h3 id={plannedId} className="text-xs font-semibold text-fg-muted">
            {t("tools.groups.planned")}
          </h3>
          <ul aria-labelledby={plannedId} className={list}>
            {planned.map((tool) => (
              <ToolRow key={tool.id} tool={tool} />
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function ToolRow({ tool }: { tool: AgentTool }) {
  const t = useT("agents");
  const l = useL();
  return (
    <li data-wiring={tool.wiring} className="flex items-center gap-4 px-4 py-3">
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <code dir="ltr" className="font-mono text-[13px] font-medium text-fg">
            {tool.id}
          </code>
          <Chip tone={tool.access === "write" ? "warning" : "neutral"}>
            {t(`tools.access.${tool.access}`)}
          </Chip>
          <Chip
            tone="neutral"
            className={cn(
              tool.wiring === "planned" &&
                "bg-transparent ring-1 ring-line-strong ring-inset",
            )}
          >
            {t(`tools.wiring.${tool.wiring}`)}
          </Chip>
        </div>
        <p className="text-sm text-fg-muted">{l(tool.summary)}</p>
        {tool.wiring === "planned" && (
          <p className="text-xs text-fg-subtle">{t("tools.planned")}</p>
        )}
        {tool.wiring === "model" && tool.locked && (
          <p className="text-xs text-fg-subtle">{t("tools.lockedReason")}</p>
        )}
      </div>
      <div
        dir="ltr"
        className="hidden w-48 shrink-0 flex-wrap justify-end gap-1 lg:flex"
      >
        {tool.systems.map((s) => (
          <span
            key={s}
            className="rounded-sm bg-sunk px-1.5 py-0.5 font-mono text-[11px] text-fg-muted"
          >
            {s}
          </span>
        ))}
      </div>
      {tool.wiring === "model" && tool.locked && (
        <span className="inline-flex w-24 shrink-0 items-center justify-end gap-1 text-xs font-medium text-fg-subtle">
          <Lock aria-hidden="true" className="size-3" strokeWidth={2} />
          {t("tools.locked")}
        </span>
      )}
    </li>
  );
}
