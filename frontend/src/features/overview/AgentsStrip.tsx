"use client";

import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useId, type ReactNode } from "react";
import { AiTag } from "@/components/domain/AiTag";
import { useLocale, useT } from "@/i18n/I18nProvider";
import { formatPercent } from "@/lib/format";
import type { AgentStats } from "./select";

/** L0 and L1 at a glance: up, what they did today, and how they've done over 30 days. */
export function AgentsStrip({ stats }: { stats: AgentStats }) {
  const t = useT("overview");
  const { locale } = useLocale();
  const headingId = useId();
  const { l0, l1 } = stats;

  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <header className="flex items-center justify-between gap-4">
        <h2 id={headingId} className="text-sm font-semibold">
          {t("agents.heading")}
        </h2>
        <Link
          href={`/${locale}/agents`}
          className="inline-flex items-center gap-1 text-xs text-fg-muted hover:text-fg"
        >
          {t("agents.open")}
          <ArrowUpRight
            aria-hidden="true"
            className="size-3.5 rtl:-scale-x-100"
          />
        </Link>
      </header>
      <div className="grid grid-cols-2 gap-4">
        <Agent
          name={t("agents.l0.name")}
          today={t("agents.l0.handedOver", { count: l0.handedOver })}
          record={t("agents.l0.containment", {
            value: formatPercent(l0.containment, locale),
          })}
          window={t("agents.l0.window")}
        />
        <Agent
          name={t("agents.l1.name")}
          today={t("agents.l1.verdicts", { count: l1.verdicts })}
          record={t("agents.l1.accuracy", {
            value: formatPercent(l1.accuracy, locale),
          })}
          window={t("agents.l1.window")}
          extra={
            l1.avgConfidence !== undefined && (
              <span className="flex items-center gap-2 text-xs text-fg-subtle">
                {t("agents.l1.average")}
                <AiTag confidence={l1.avgConfidence} />
              </span>
            )
          }
        />
      </div>
    </section>
  );
}

function Agent({
  name,
  today,
  record,
  window,
  extra,
}: {
  name: string;
  today: string;
  record: string;
  window: string;
  extra?: ReactNode;
}) {
  const t = useT("overview");
  return (
    <div className="space-y-2.5 rounded-xl border border-line px-4 pt-3.5 pb-4">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium text-fg">{name}</span>
        <span className="inline-flex items-center gap-1.5 text-xs text-success-fg">
          <span
            aria-hidden="true"
            className="size-1.5 rounded-full bg-success"
          />
          {t("agents.online")}
        </span>
      </div>
      <p className="tabular text-sm text-fg">{today}</p>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <p className="text-xs text-fg-muted">
          {record}
          <span className="text-fg-subtle"> · {window}</span>
        </p>
        {extra}
      </div>
    </div>
  );
}
