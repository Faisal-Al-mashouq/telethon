"use client";

import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useId } from "react";
import { scenarios } from "@/data/scenarios";
import { StageChip } from "@/features/incidents/StageChip";
import type { IncidentRow } from "@/features/incidents/select";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";

/** Incidents still on the relay, each opening its own page. */
export function OpenIncidents({ rows }: { rows: IncidentRow[] }) {
  const t = useT("overview");
  const tc = useT("common");
  const l = useL();
  const { locale } = useLocale();
  const headingId = useId();

  return (
    <section
      aria-labelledby={headingId}
      className="rounded-xl border border-line bg-surface shadow-e1"
    >
      <header className="flex items-center justify-between gap-4 px-4 pt-3.5 pb-2.5">
        <h2 id={headingId} className="text-sm font-semibold">
          {t("incidents.heading")}
        </h2>
        <Link
          href={`/${locale}/incidents`}
          className="inline-flex items-center gap-1 text-xs text-fg-muted hover:text-fg"
        >
          {t("incidents.all")}
          <ArrowUpRight
            aria-hidden="true"
            className="size-3.5 rtl:-scale-x-100"
          />
        </Link>
      </header>
      {rows.length === 0 ? (
        <p className="px-4 pt-2 pb-6 text-sm text-fg-muted">
          {t("incidents.empty")}
        </p>
      ) : (
        <ul
          aria-labelledby={headingId}
          className="divide-y divide-line border-t border-line"
        >
          {rows.map(({ incident, stage, customerCount }) => (
            <li key={incident.id}>
              <Link
                href={`/${locale}/incidents/${incident.id}`}
                className="flex items-center gap-4 px-4 py-3 transition-colors hover:bg-sunk"
              >
                <span className="min-w-0 flex-1 space-y-1">
                  <span className="block truncate text-sm font-medium text-fg">
                    {l(scenarios[incident.scenarioId].title)}
                  </span>
                  <span className="flex items-center gap-1.5 text-xs text-fg-subtle">
                    <span dir="ltr" className="font-mono">
                      {incident.id}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular">
                      {tc("customers", { count: customerCount })}
                    </span>
                  </span>
                </span>
                <StageChip stage={stage} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
