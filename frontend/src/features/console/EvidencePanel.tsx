"use client";

import { ChevronRight, ExternalLink } from "lucide-react";
import type { ReactNode } from "react";
import type { Evidence } from "@/data/types";
import { useT } from "@/i18n/I18nProvider";
import { LogLines } from "./LogLines";
import { Sparkline } from "./Sparkline";
import { TraceWaterfall } from "./TraceWaterfall";

/** Mock deep links: the real Logfire project URL comes with the backend wiring. */
export function logfireUrl(traceId: string, view: "trace" | "logs" | "metric") {
  const q = encodeURIComponent(`trace_id='${traceId}'`);
  return `https://logfire.pydantic.dev/soob/caserelay?view=${view}&q=${q}`;
}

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
          <Block
            title={t("evidence.trace")}
            link={logfireUrl(evidence.traceId, "trace")}
          >
            <TraceWaterfall spans={evidence.trace} />
          </Block>
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_15rem]">
            <Block
              title={t("evidence.logs")}
              link={logfireUrl(evidence.traceId, "logs")}
            >
              <LogLines lines={evidence.logs} />
            </Block>
            <Block
              title={t("evidence.metric")}
              link={logfireUrl(evidence.traceId, "metric")}
            >
              <Sparkline series={evidence.metric} />
            </Block>
          </div>
        </div>
      </details>
    </section>
  );
}

function Block({
  title,
  link,
  children,
}: {
  title: string;
  link: string;
  children: ReactNode;
}) {
  const t = useT("console");
  return (
    <div className="min-w-0 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-medium text-fg-subtle">{title}</h3>
        <a
          href={link}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 rounded-sm text-xs font-medium text-accent-fg hover:underline"
        >
          {t("evidence.openLogfire")}
          <span className="sr-only">: {title}</span>
          <ExternalLink aria-hidden="true" className="size-3.5" />
        </a>
      </div>
      {children}
    </div>
  );
}
