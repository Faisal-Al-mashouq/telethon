"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type KeyboardEvent, useEffect, useId, useMemo, useRef } from "react";
import { useScreenState } from "@/components/app/useScreenState";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatePanel } from "@/components/ui/StatePanel";
import { type AgentId, agentIds, agents, builtTools } from "@/data/agents";
import { useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { useAgentConfig } from "@/store/agentConfig";
import { useNow } from "@/store/clock";
import { useDemo } from "@/store/demo";
import { AgentOverview } from "./AgentOverview";
import { AgentPicker } from "./AgentPicker";
import { AgentSettings } from "./AgentSettings";
import { useAgentModel } from "./agentModel";
import { KnowledgeList } from "./KnowledgeList";
import { agentStats } from "./select";
import { ToolList } from "./ToolList";

const paneHeight = "h-[calc(100dvh-var(--staff-header-h)-var(--presenter-h))]";

const tabs = ["knowledge", "tools", "settings"] as const;
type Tab = (typeof tabs)[number];

const pick = <T extends string>(
  value: string | null,
  options: readonly T[],
): T =>
  (options as readonly string[]).includes(value ?? "")
    ? (value as T)
    : options[0];

/** What L0 and L1 know, which tools they may call, and the limits they work within. */
export function AgentsScreen() {
  const t = useT("agents");
  const tc = useT("common");
  const { dir } = useLocale();
  const params = useSearchParams();
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const { state, retry } = useScreenState();
  const data = useDemo((s) => s.data);
  const now = useNow();
  const load = useAgentConfig((s) => s.load);
  const stats = useMemo(() => agentStats(data, now), [data, now]);
  const model = useAgentModel();
  const tabIds = useId();
  const tabRefs = useRef<Record<Tab, HTMLButtonElement | null>>({
    knowledge: null,
    tools: null,
    settings: null,
  });

  useEffect(load, [load]);

  const agentId: AgentId = pick(params.get("agent"), agentIds);
  const tab: Tab = pick(params.get("tab"), tabs);
  const agent = agents[agentId];

  const openTab = (next: Tab) => {
    const query = new URLSearchParams(params.toString());
    if (next === tabs[0]) query.delete("tab");
    else query.set("tab", next);
    const qs = query.toString();
    router.replace(`${pathname}${qs ? `?${qs}` : ""}`, { scroll: false });
  };

  const onTabKey = (e: KeyboardEvent) => {
    const forward = dir === "rtl" ? "ArrowLeft" : "ArrowRight";
    const back = dir === "rtl" ? "ArrowRight" : "ArrowLeft";
    const i = tabs.indexOf(tab);
    const next =
      e.key === forward
        ? tabs[(i + 1) % tabs.length]
        : e.key === back
          ? tabs[(i - 1 + tabs.length) % tabs.length]
          : e.key === "Home"
            ? tabs[0]
            : e.key === "End"
              ? tabs[tabs.length - 1]
              : undefined;
    if (!next) return;
    e.preventDefault();
    tabRefs.current[next]?.focus();
    openTab(next);
  };

  if (state === "loading")
    return <AgentsSkeleton label={tc("states.loading")} />;
  if (state === "error" || state === "empty") {
    return (
      <div className={`frame grid place-items-center ${paneHeight}`}>
        {state === "error" ? (
          <StatePanel kind="error" onRetry={retry} />
        ) : (
          <StatePanel
            kind="empty"
            title={t("empty.title")}
            body={t("empty.body")}
          />
        )}
      </div>
    );
  }

  return (
    <div className={`grid grid-cols-[20rem_minmax(0,1fr)] gap-2 ${paneHeight}`}>
      <aside className="glass relative min-h-0 overflow-y-auto rounded-2xl">
        <AgentPicker current={agentId} model={model} />
      </aside>
      <div className="frame min-h-0 overflow-y-auto">
        <div className="mx-auto max-w-[60rem] space-y-8 px-10 pt-9 pb-16">
          <AgentOverview agent={agent} stats={stats} model={model} />
          <div className="space-y-6">
            <div
              role="tablist"
              aria-label={t("tabs.label")}
              onKeyDown={onTabKey}
              className="flex gap-6 border-b border-line"
            >
              {tabs.map((id) => {
                const selected = id === tab;
                return (
                  <button
                    key={id}
                    ref={(el) => {
                      tabRefs.current[id] = el;
                    }}
                    type="button"
                    role="tab"
                    id={`${tabIds}-${id}`}
                    aria-selected={selected}
                    aria-controls={`${tabIds}-panel`}
                    tabIndex={selected ? 0 : -1}
                    onClick={() => openTab(id)}
                    className={cn(
                      "relative -mb-px h-10 border-b-2 text-sm font-medium transition-colors",
                      selected
                        ? "border-accent text-fg"
                        : "border-transparent text-fg-muted hover:text-fg",
                    )}
                  >
                    {t(`tabs.${id}`)}
                    {id !== "settings" && (
                      <span
                        aria-hidden="true"
                        className="tabular ms-1.5 text-xs text-fg-subtle"
                      >
                        {id === "knowledge"
                          ? agent.knowledge.length
                          : builtTools(agent).length}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <div
              role="tabpanel"
              id={`${tabIds}-panel`}
              aria-labelledby={`${tabIds}-${tab}`}
            >
              {tab === "knowledge" && <KnowledgeList agent={agent} now={now} />}
              {tab === "tools" && <ToolList agent={agent} />}
              {tab === "settings" && <AgentSettings agent={agent} />}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function AgentsSkeleton({ label }: { label: string }) {
  return (
    <div
      role="status"
      aria-label={label}
      className={`grid grid-cols-[20rem_minmax(0,1fr)] gap-2 ${paneHeight}`}
    >
      <div className="glass space-y-3 rounded-2xl p-5">
        <Skeleton className="h-6 w-28" />
        <Skeleton className="h-4 w-56" />
        <Skeleton className="mt-6 h-14 w-full rounded-xl" />
        <Skeleton className="h-14 w-full rounded-xl" />
      </div>
      <div className="frame space-y-6 px-10 pt-9">
        <div className="flex gap-4">
          <Skeleton className="size-11 rounded-xl" />
          <div className="space-y-2">
            <Skeleton className="h-5 w-44" />
            <Skeleton className="h-4 w-96" />
          </div>
        </div>
        <Skeleton className="h-20 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    </div>
  );
}
