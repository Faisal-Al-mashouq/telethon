"use client";

import { Lock, PlugZap } from "lucide-react";
import { Chip } from "@/components/ui/Chip";
import { Switch } from "@/components/ui/Switch";
import { switchable, type AgentDefinition } from "@/data/agents";
import { useL, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { useAgentConfig } from "@/store/agentConfig";

/**
 * The agent's tools, each marked by how it really runs: a tool its model calls (with a switch,
 * unless it must stay on), a step the chat runs in its own code, or one that isn't built yet.
 */
export function ToolList({ agent }: { agent: AgentDefinition }) {
  const t = useT("agents");
  const l = useL();
  const enabled = useAgentConfig((s) => s.settings.tools[agent.id]);
  const setTool = useAgentConfig((s) => s.setTool);

  return (
    <div className="space-y-4">
      <p className="text-sm text-fg-muted">{t(`tools.caption.${agent.id}`)}</p>
      <ul className="divide-y divide-line overflow-hidden rounded-xl ring-1 ring-line">
        {agent.tools.map((tool) => {
          const canSwitch = switchable(tool);
          const on = !canSwitch || enabled[tool.id] !== false;
          return (
            <li
              key={tool.id}
              data-wiring={tool.wiring}
              className={cn(
                "flex items-center gap-4 px-4 py-3 transition-opacity",
                !on && "opacity-60",
              )}
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <code
                    dir="ltr"
                    className="font-mono text-[13px] font-medium text-fg"
                  >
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
                  <p className="text-xs text-fg-subtle">
                    {t("tools.lockedReason")}
                  </p>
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
              <div className="flex w-24 shrink-0 justify-end">
                {tool.wiring !== "model" ? null : tool.locked ? (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-fg-subtle">
                    <Lock
                      aria-hidden="true"
                      className="size-3"
                      strokeWidth={2}
                    />
                    {t("tools.locked")}
                  </span>
                ) : (
                  <Switch
                    checked={on}
                    onChange={(next) => setTool(agent.id, tool.id, next)}
                    label={t("tools.allow", { tool: tool.id })}
                  />
                )}
              </div>
            </li>
          );
        })}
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
    </div>
  );
}
