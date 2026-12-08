"use client";

import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { FixProgressBar } from "./FixProgressBar";
import { formatLatency } from "./format";
import { IncidentStatusChip } from "./IncidentStatusChip";
import { SentinelOwnerChip } from "./SentinelOwnerChip";
import type { SentinelIncident } from "./types";

/** Every published incident as a card; the pressed one fills the detail column. */
export function IncidentList({
  incidents,
  selectedId,
  onSelect,
}: {
  incidents: SentinelIncident[];
  selectedId?: string;
  onSelect: (id: string) => void;
}) {
  const t = useT("sentinel");
  const tc = useT("common");
  const l = useL();
  const { locale } = useLocale();
  if (incidents.length === 0) return null;

  return (
    <section aria-labelledby="sentinel-incidents" className="space-y-2">
      <div className="flex items-baseline justify-between px-1">
        <h2 id="sentinel-incidents" className="text-sm font-semibold">
          {t("incidents.title")}
        </h2>
        <span className="tabular text-xs text-fg-muted">
          {t("incidents.count", { count: incidents.length })}
        </span>
      </div>
      <ul aria-label={t("incidents.label")} className="space-y-2">
        {incidents.map((incident) => {
          const selected = incident.id === selectedId;
          return (
            <li key={incident.id} className="animate-enter">
              <button
                type="button"
                aria-pressed={selected}
                onClick={() => onSelect(incident.id)}
                className={cn(
                  "w-full space-y-2 rounded-lg border bg-surface p-3 text-start shadow-e1 transition-colors",
                  selected
                    ? "border-accent-line ring-1 ring-accent-line"
                    : "border-line hover:bg-sunk",
                )}
              >
                <span className="line-clamp-2 block text-sm font-semibold text-fg">
                  {l(incident.title)}
                </span>
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <SentinelOwnerChip
                    owner={incident.owner}
                    aggregatorId={incident.ownerAggregatorId}
                    quiet
                  />
                  <span className="tabular text-xs text-fg-muted">
                    {tc("customers", { count: incident.blastRadius })}
                  </span>
                  <IncidentStatusChip
                    status={incident.status}
                    remediation={incident.remediation}
                  />
                </span>
                <span aria-hidden="true" className="block">
                  <FixProgressBar
                    remediation={incident.remediation}
                    size="sm"
                  />
                </span>
                <span className="tabular block text-xs text-fg-subtle">
                  {t("incidents.latency", {
                    time: formatLatency(incident.detectionLatencyMs, locale),
                  })}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
