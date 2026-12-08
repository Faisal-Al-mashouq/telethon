"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  ChevronDown,
  Pause,
  Play,
  RotateCcw,
  Users,
  Wrench,
} from "lucide-react";
import { PORTAL_AGGREGATOR, aggregators } from "@/data/fixtures";
import { scenarioIds, scenarios } from "@/data/scenarios";
import { SentinelPresenterGroup } from "@/features/sentinel/SentinelPresenterGroup";
import type { ScenarioId } from "@/data/types";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { formatTimer } from "@/lib/format";
import { isTypingTarget, shortcutKey } from "@/lib/keys";
import { useNow } from "@/store/clock";
import { useDemo, whenApplied } from "@/store/demo";

const SPAWN_COUNT = 20;
const RESET_ARM_MS = 3000;

const surfaces = [
  { key: "go.chat", path: "chat" },
  { key: "go.console", path: "console" },
  { key: "go.incident", path: "incidents", newest: true },
  { key: "go.scorecard", path: "scorecard" },
  { key: "go.sentinel", path: "sentinel" },
] as const;

/** The scenario of the most recently opened case: "spawn" adds customers with that fault. */
function latestScenario(): ScenarioId {
  const cases = Object.values(useDemo.getState().data.cases);
  const latest = cases.reduce<(typeof cases)[number] | undefined>(
    (a, c) => (!a || c.openedAt > a.openedAt ? c : a),
    undefined,
  );
  return latest?.scenarioId ?? 5;
}

/** The incident created last: where the grouping moment of the live demo shows. */
function useNewestIncidentId(): string | undefined {
  return useDemo((s) => {
    let newest: { id: string; createdAt: number } | undefined;
    for (const inc of Object.values(s.data.incidents)) {
      if (!newest || inc.createdAt > newest.createdAt) newest = inc;
    }
    return newest?.id;
  });
}

/**
 * The newest open case at a partner that has no portal or agent in the demo (Rawabi, Sahab): only
 * the presenter can post its fix, or Scenarios 4 and 6 never close.
 */
function useOwnerFixCase() {
  return useDemo((s) => {
    let newest:
      { id: string; aggregatorId: string; sentAt: number } | undefined;
    for (const ac of Object.values(s.data.aggregatorCases)) {
      if (ac.aggregatorId === PORTAL_AGGREGATOR) continue;
      if (ac.status === "fixed" || ac.status === "returned") continue;
      if (!newest || ac.sentAt > newest.sentAt) newest = ac;
    }
    return newest;
  });
}

function Divider() {
  return <span aria-hidden className="mx-1 h-6 w-px shrink-0 bg-ink-line" />;
}

/** Demo-only controls for the person presenting. Hidden until Shift+D, so the audience only sees the product. */
export function PresenterBar() {
  const { locale } = useLocale();
  const t = useT("presenter");
  const l = useL();
  const now = useNow();
  const open = useDemo((s) => s.presenterOpen);
  const timer = useDemo((s) => s.presenterTimer);
  const agentAuto = useDemo((s) => s.data.agentAuto);
  const newestIncident = useNewestIncidentId();
  // On Sentinel, the scenario and spawn buttons would add customer-reported cases: swap them out.
  const sentinel = /\/sentinel(\/|$)/.test(usePathname() ?? "");
  const ownerFix = useOwnerFixCase();
  const [armed, setArmed] = useState(false);
  const disarm = useRef<number | undefined>(undefined);

  useEffect(() => {
    document.documentElement.dataset.presenter = open ? "open" : "closed";
  }, [open]);
  useEffect(() => () => window.clearTimeout(disarm.current), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.repeat || !e.shiftKey || isTypingTarget(e.target)) return;
      if (shortcutKey(e) !== "d") return;
      e.preventDefault();
      const s = useDemo.getState();
      s.setPresenterOpen(!s.presenterOpen);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const running =
    timer.startedAt !== undefined && timer.stoppedAt === undefined;
  const elapsed =
    timer.startedAt === undefined
      ? 0
      : Math.max(0, (timer.stoppedAt ?? now) - timer.startedAt);
  const clock = (
    <span
      role="timer"
      aria-label={t("timer.label")}
      className="tabular text-lg font-semibold"
      dir="ltr"
    >
      {formatTimer(elapsed)}
    </span>
  );

  if (!open) return null;

  const trigger = (id: ScenarioId) => {
    const message = t("toast.triggered", { title: l(scenarios[id].title) });
    whenApplied(useDemo.getState().trigger(id), () => toast.message(message));
  };
  const spawn = () => {
    whenApplied(useDemo.getState().spawn(SPAWN_COUNT, latestScenario()), () =>
      toast.message(t("toast.spawned", { count: SPAWN_COUNT })),
    );
  };
  const postOwnerFix = () => {
    if (!ownerFix) return;
    const store = useDemo.getState();
    const ac = store.data.aggregatorCases[ownerFix.id];
    if (!ac) return;
    const name = l(aggregators[ac.aggregatorId].name);
    whenApplied(
      store.postFix(
        ac.id,
        `${ac.aggregatorId}-ops`,
        scenarios[ac.scenarioId].fixNote,
      ),
      () => toast.message(t("toast.ownerFixed", { aggregator: name })),
    );
  };
  const reset = () => {
    window.clearTimeout(disarm.current);
    if (!armed) {
      setArmed(true);
      disarm.current = window.setTimeout(() => setArmed(false), RESET_ARM_MS);
      return;
    }
    setArmed(false);
    whenApplied(useDemo.getState().reset(), () =>
      toast.message(t("toast.reset")),
    );
  };

  const ctl =
    "inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-md px-2.5 text-sm font-medium text-ink-fg transition-[background-color,transform] duration-150 hover:bg-ink-raised active:scale-[0.96] [&_svg]:size-4";

  return (
    <section
      aria-label={t("label")}
      data-surface="ink"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-ink-line bg-ink text-ink-fg"
    >
      <div className="flex h-14 items-center gap-1 overflow-x-auto px-3">
        <button
          type="button"
          className={cn(ctl, "px-2")}
          aria-label={t("collapse")}
          title={t("hint")}
          onClick={() => useDemo.getState().setPresenterOpen(false)}
        >
          <ChevronDown aria-hidden strokeWidth={1.75} />
        </button>

        <div className="flex items-center gap-1 ps-1">
          <span
            className={cn(
              "me-1 min-w-[5.5ch] text-center",
              !running && elapsed === 0 && "text-ink-fg-muted",
            )}
          >
            {clock}
          </span>
          <button
            type="button"
            className={cn(ctl, "px-2")}
            aria-label={running ? t("timer.pause") : t("timer.start")}
            onClick={() => useDemo.getState().timer(running ? "stop" : "start")}
          >
            {running ? (
              <Pause aria-hidden strokeWidth={1.75} />
            ) : (
              <Play aria-hidden strokeWidth={1.75} />
            )}
          </button>
          <button
            type="button"
            className={cn(ctl, "px-2 text-ink-fg-muted")}
            aria-label={t("timer.reset")}
            disabled={timer.startedAt === undefined}
            onClick={() => useDemo.getState().timer("reset")}
          >
            <RotateCcw aria-hidden strokeWidth={1.75} />
          </button>
        </div>

        <Divider />

        {sentinel ? (
          <SentinelPresenterGroup />
        ) : (
          <>
            <div
              role="group"
              aria-label={t("scenarios.label")}
              className="flex items-center gap-1"
            >
              {scenarioIds.map((id) => {
                const owner = scenarios[id].verdict.owner;
                const title = l(scenarios[id].title);
                return (
                  <button
                    key={id}
                    type="button"
                    title={title}
                    aria-label={t("scenarios.trigger", { title })}
                    onClick={() => trigger(id)}
                    className={cn(
                      ctl,
                      "tabular w-9 bg-ink-raised px-0 hover:bg-ink-line",
                    )}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "size-1.5 rounded-full",
                        owner === "aggregator"
                          ? "bg-agg-line"
                          : owner === "soob"
                            ? "bg-accent-line"
                            : owner === "customer"
                              ? "bg-ink-fg"
                              : "bg-warning",
                      )}
                    />
                    {id}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              className={cn(ctl, "ms-1 bg-ink-raised hover:bg-ink-line")}
              aria-label={t("spawn.label", { count: SPAWN_COUNT })}
              title={t("spawn.hint", { count: SPAWN_COUNT })}
              onClick={spawn}
            >
              <Users aria-hidden strokeWidth={1.75} />
              <span className="tabular" dir="ltr">
                +{SPAWN_COUNT}
              </span>
            </button>
          </>
        )}

        <Divider />

        <button
          type="button"
          role="switch"
          aria-checked={agentAuto}
          aria-label={t("agent.label")}
          onClick={() => useDemo.getState().setAgentAuto(!agentAuto)}
          className={cn(ctl, "gap-2")}
        >
          <span className="text-ink-fg-muted">{t("agent.label")}</span>
          <span
            aria-hidden
            className={cn(
              "relative h-4 w-7 rounded-full transition-colors duration-150",
              agentAuto ? "bg-agg" : "bg-ink-line",
            )}
          >
            <span
              className={cn(
                "absolute start-0.5 top-0.5 size-3 rounded-full bg-white transition-transform duration-150 ease-out",
                agentAuto && "translate-x-3 rtl:-translate-x-3",
              )}
            />
          </span>
          <span className="w-[5ch] text-start">
            {agentAuto ? t("agent.on") : t("agent.off")}
          </span>
        </button>

        {!sentinel && (
          <button
            type="button"
            className={cn(ctl, "disabled:opacity-50")}
            disabled={!ownerFix}
            aria-label={
              ownerFix
                ? t("ownerFix.label", {
                    aggregator: l(aggregators[ownerFix.aggregatorId].name),
                  })
                : t("ownerFix.none")
            }
            title={t("ownerFix.hint")}
            onClick={postOwnerFix}
          >
            <Wrench aria-hidden strokeWidth={1.75} />
            <span className="text-ink-fg-muted">{t("ownerFix.short")}</span>
          </button>
        )}

        <Divider />

        <nav aria-label={t("go.label")} className="flex items-center gap-0.5">
          {surfaces.map((s) => (
            <Link
              key={s.path}
              href={
                "newest" in s && newestIncident
                  ? `/${locale}/${s.path}/${newestIncident}`
                  : `/${locale}/${s.path}`
              }
              className={cn(ctl, "text-ink-fg-muted hover:text-ink-fg")}
            >
              {t(s.key)}
            </Link>
          ))}
        </nav>

        <button
          type="button"
          onClick={reset}
          className={cn(
            ctl,
            "ms-auto text-ink-fg-muted",
            armed && "bg-danger text-white hover:bg-danger",
          )}
        >
          {armed ? t("reset.confirm") : t("reset.label")}
        </button>
      </div>
    </section>
  );
}
