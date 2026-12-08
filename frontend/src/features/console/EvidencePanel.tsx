"use client";

import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import type { Evidence } from "@/data/types";
import { useT } from "@/i18n/I18nProvider";
import { LogLines } from "./LogLines";
import { Sparkline } from "./Sparkline";
import { TraceWaterfall } from "./TraceWaterfall";

/** What L1 based its verdict on: the trace, the logs around the failure and the metric spike. */
export function EvidencePanel({
  evidence,
  className,
}: {
  evidence: Evidence;
  className?: string;
}) {
  const t = useT("console");
  return (
    <section aria-labelledby="evidence-heading" className={className}>
      <details className="group/fold rounded-xl bg-sunk">
        <summary className="flex cursor-pointer list-none items-center gap-3 rounded-xl px-5 py-3.5 text-fg-muted transition-colors hover:text-fg [&::-webkit-details-marker]:hidden">
          <ChevronRight
            aria-hidden="true"
            className="size-4 shrink-0 text-fg-subtle transition-transform group-open/fold:rotate-90 rtl:-scale-x-100 rtl:group-open/fold:-rotate-90"
          />
          <h2 id="evidence-heading" className="text-sm font-medium text-fg">
            {t("evidence.heading")}
          </h2>
          <span className="text-xs text-fg-subtle">
            {t("evidence.trace")}{" "}
            <span className="font-mono" dir="ltr">
              {evidence.traceId}
            </span>
          </span>
        </summary>
        <div className="space-y-6 px-5 pt-1 pb-5">
          {/* The demo's telemetry is seeded, and no Logfire project backs it: say so, rather than
              link to a sign-in wall. */}
          <p className="text-xs text-fg-subtle">{t("evidence.sample")}</p>
          <Block title={t("evidence.trace")}>
            <TraceWaterfall spans={evidence.trace} />
          </Block>
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_15rem]">
            <Block title={t("evidence.logs")}>
              <LogLines lines={evidence.logs} />
            </Block>
            <Block title={t("evidence.metric")}>
              <Sparkline series={evidence.metric} />
            </Block>
          </div>
        </div>
      </details>
    </section>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="min-w-0 space-y-2">
      <h3 className="text-xs font-medium text-fg-subtle">{title}</h3>
      {children}
    </div>
  );
}
