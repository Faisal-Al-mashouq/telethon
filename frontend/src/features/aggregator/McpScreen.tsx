"use client";

import { useScreenState } from "@/components/app/useScreenState";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatePanel } from "@/components/ui/StatePanel";
import { aggregators, PORTAL_AGGREGATOR, people } from "@/data/fixtures";
import { useL, useT } from "@/i18n/I18nProvider";
import { useNow } from "@/store/clock";
import { useDemo } from "@/store/demo";
import { pageFrame } from "./AggregatorCasesScreen";
import { McpActivityLog } from "./McpActivityLog";
import { McpConnection } from "./McpConnection";
import { McpToolList } from "./McpToolList";
import { agentActivity, demoApiKey } from "./select";

/** The partner's agent integration: how to connect, what it can do and what it is doing now. */
export function McpScreen() {
  const t = useT("aggregator");
  const tc = useT("common");
  const l = useL();
  const { state, retry } = useScreenState();
  const data = useDemo((s) => s.data);
  const setAgentAuto = useDemo((s) => s.setAgentAuto);
  const now = useNow();
  const partner = aggregators[PORTAL_AGGREGATOR];

  if (state === "loading")
    return (
      <div
        role="status"
        aria-label={tc("states.loading")}
        className={pageFrame}
      >
        <Skeleton className="h-7 w-48" />
        <Skeleton className="mt-3 h-4 w-[32rem] max-w-full" />
        <div className="mt-8 grid gap-6 lg:grid-cols-[26rem_minmax(0,1fr)]">
          <Skeleton className="h-72 w-full rounded-lg" />
          <Skeleton className="h-96 w-full rounded-lg" />
        </div>
      </div>
    );

  const activity =
    state === "ready" ? agentActivity(data, PORTAL_AGGREGATOR) : [];
  const lastSeen = activity.find((a) => a.direction === "in")?.at;

  return (
    <div className={pageFrame}>
      <header className="max-w-2xl space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">
          {t("mcp.title")}
        </h1>
        <p className="text-base text-fg-muted">{t("mcp.intro")}</p>
      </header>
      {state === "error" ? (
        <div className="mt-8 rounded-lg border border-line bg-surface shadow-e1">
          <StatePanel kind="error" onRetry={retry} />
        </div>
      ) : (
        <div className="mt-8 grid items-start gap-6 lg:grid-cols-[26rem_minmax(0,1fr)]">
          <div className="space-y-6">
            <McpConnection
              endpoint={partner.mcpEndpoint}
              apiKey={demoApiKey(partner.id)}
              connected={partner.agentConnected}
              agentName={l(people["nova-agent"].name)}
              lastSeen={lastSeen}
              now={now}
              auto={data.agentAuto}
              onAutoChange={setAgentAuto}
            />
            <McpToolList />
          </div>
          <McpActivityLog activity={activity} />
        </div>
      )}
    </div>
  );
}
