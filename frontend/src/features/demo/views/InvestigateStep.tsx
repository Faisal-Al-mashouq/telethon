"use client";

import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";
import { aggregatorName, formatConfidence } from "../format";
import type { RelayView } from "../stagedRelay";
import { CHECK_BEAT_MS } from "../steps";
import { OwnerTag } from "./DetectStep";
import { Eyebrow, Figure, LiveRegion, SideRegion } from "./StagePanel";

/**
 * What each of L1's tools is called on the stage, generically (traces, logs, metrics, not a
 * vendor's tool name), with a one-line result written for the room. The full tool calls, args
 * and findings stay in the console.
 */
export const STAGE_CHECKS: Record<
  string,
  "order" | "traces" | "logs" | "deploys" | "metrics" | "partner" | "runbook"
> = {
  "orders.read": "order",
  "logfire.query_traces": "traces",
  "logfire.query_logs": "logs",
  "deploys.recent": "deploys",
  "logfire.query_metrics": "metrics",
  "operator.status": "partner",
  "runbooks.search": "runbook",
};

/** How many of L1's checks are on screen `reveal` ms into the frame: one per beat, the first at once. */
export function callsShown(reveal: number, total: number): number {
  if (!Number.isFinite(reveal)) return total;
  return Math.min(total, Math.floor(Math.max(0, reveal) / CHECK_BEAT_MS) + 1);
}

/**
 * Frame 5: L1 investigates. Its seven checks tick in one per beat (the run itself finished during
 * prepare), each as "check → one-line result" in the stage's language; then the verdict and the same
 * step at every partner. The side column counts the customers grouping with Hana's case.
 */
export function InvestigateStep({
  relay,
  reveal,
}: {
  relay: RelayView;
  reveal: number;
}) {
  const t = useT("demo");
  const l = useL();
  const { locale } = useLocale();
  const num = (n: number) => formatNumber(n, locale);
  const shown = callsShown(reveal, relay.calls.length);
  const calls = relay.calls.slice(0, shown);
  const verdictShown =
    relay.reviewable &&
    relay.calls.length > 0 &&
    shown === relay.calls.length &&
    reveal >= relay.calls.length * CHECK_BEAT_MS;
  const owner = relay.verdict.ownerAggregatorId;
  const peers = [...relay.peers].sort(
    (a, b) => a.ok / a.total - b.ok / b.total,
  );

  return (
    <>
      <LiveRegion className="gap-6">
        <Eyebrow>{t("steps.investigate.checks")}</Eyebrow>
        <ol className="flex flex-col gap-3" data-calls>
          {calls.map((call) => {
            const check = STAGE_CHECKS[call.tool];
            return (
              <li
                key={call.id}
                data-check={check ?? call.tool}
                className="grid grid-cols-[20px_300px_minmax(0,1fr)] items-baseline gap-x-5 motion-safe:animate-enter"
              >
                <span
                  aria-hidden
                  data-signal={call.signal}
                  className={cn(
                    "size-4 self-center rounded-full",
                    call.signal ? "bg-accent" : "bg-line-strong",
                  )}
                />
                <span className="truncate text-[30px] font-semibold">
                  {check
                    ? t(`steps.investigate.check.${check}.label`)
                    : call.tool}
                </span>
                <span className="truncate text-[30px] text-fg-muted">
                  {check
                    ? t(`steps.investigate.check.${check}.result`)
                    : call.finding}
                </span>
              </li>
            );
          })}
        </ol>
        <section
          data-verdict
          aria-hidden={!verdictShown}
          className={cn(
            "mt-auto flex items-center gap-10 rounded-[28px] bg-surface p-8 shadow-frame transition-opacity duration-500",
            verdictShown ? "opacity-100" : "opacity-0",
          )}
        >
          <div className="flex flex-col gap-2">
            <Eyebrow>{t("steps.investigate.verdict")}</Eyebrow>
            <span className="tabular text-[96px] leading-none font-semibold text-accent-fg">
              {formatConfidence(relay.verdict.confidence, locale)}
            </span>
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-4">
            <p className="text-[30px] leading-snug font-semibold">
              {l(relay.verdict.title)}
            </p>
            <div className="flex items-center gap-4">
              <span className="text-[24px] text-fg-muted">
                {t("steps.investigate.owner")}
              </span>
              <OwnerTag aggregatorId={owner} />
            </div>
          </div>
        </section>
      </LiveRegion>
      <SideRegion className="gap-10">
        <Figure
          value={num(relay.customers)}
          label={
            <>
              {t("steps.investigate.customers")}
              <br />
              {t("steps.investigate.incident")}
            </>
          }
          tone="danger"
        />
        <section
          data-peers
          className={cn(
            "flex flex-col gap-5 transition-opacity duration-500",
            verdictShown ? "opacity-100" : "opacity-0",
          )}
        >
          <Eyebrow>{t("steps.investigate.peers")}</Eyebrow>
          {peers.map((row) => {
            const failing = row.aggregatorId === owner;
            return (
              <div key={row.aggregatorId} className="flex flex-col gap-2">
                <div className="flex items-baseline justify-between gap-4 text-[26px]">
                  <span className={cn(failing && "font-semibold")}>
                    {aggregatorName(row.aggregatorId, locale)}
                  </span>
                  <span
                    className={cn(
                      "tabular font-semibold",
                      failing ? "text-danger-fg" : "text-success-fg",
                    )}
                  >
                    {t("steps.investigate.peerRow", {
                      ok: num(row.ok),
                      total: num(row.total),
                    })}
                  </span>
                </div>
                <div className="h-4 rounded-full bg-sunk">
                  <div
                    className={cn(
                      "h-full rounded-full",
                      failing ? "bg-danger" : "bg-success",
                    )}
                    style={{
                      width: `${Math.max(2, (row.ok / row.total) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </section>
      </SideRegion>
    </>
  );
}
