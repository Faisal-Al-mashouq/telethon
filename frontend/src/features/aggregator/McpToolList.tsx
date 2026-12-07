"use client";

import type { McpTool } from "@/data/types";
import { useT } from "@/i18n/I18nProvider";

/** Tools the partner's agent calls on CaseRelay. */
export const AGENT_TOOLS = [
  "list_open_cases",
  "get_case",
  "get_evidence",
  "update_status",
  "post_fix",
] as const satisfies readonly McpTool[];

/** Events CaseRelay pushes to the agent. */
export const PUSHED_EVENTS = [
  "notify_new_case",
  "reminder",
] as const satisfies readonly McpTool[];

export function McpToolList() {
  const t = useT("aggregator");
  return (
    <section
      aria-labelledby="mcp-tools-heading"
      className="rounded-lg border border-line bg-surface shadow-e1"
    >
      <h2
        id="mcp-tools-heading"
        className="border-b border-line px-5 py-3 text-md font-semibold"
      >
        {t("mcp.tools")}
      </h2>
      <div className="space-y-4 p-5">
        <ToolGroup label={t("mcp.toolsCalls")} tools={AGENT_TOOLS} />
        <ToolGroup label={t("mcp.toolsEvents")} tools={PUSHED_EVENTS} />
      </div>
    </section>
  );
}

function ToolGroup({
  label,
  tools,
}: {
  label: string;
  tools: readonly McpTool[];
}) {
  const t = useT("aggregator");
  return (
    <div className="space-y-2">
      <h3 className="text-xs font-semibold text-fg-muted">{label}</h3>
      <ul aria-label={label} className="space-y-2">
        {tools.map((tool) => (
          <li key={tool} className="space-y-0.5">
            <code dir="ltr" className="font-mono text-sm font-medium text-fg">
              {tool}
            </code>
            <p className="text-sm text-fg-muted">{t(`mcp.tool.${tool}`)}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
