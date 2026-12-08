"use client";

import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { formatClock } from "@/lib/format";
import type { EvidenceItem } from "./types";

/** The claims behind an incident, each with the time of the event it rests on. */
export function EvidenceList({ items }: { items: EvidenceItem[] }) {
  const t = useT("sentinel");
  const l = useL();
  const { locale } = useLocale();
  if (items.length === 0) return null;
  const sorted = [...items].sort((a, b) => a.ts - b.ts);

  return (
    <section
      aria-labelledby="sentinel-evidence"
      className="rounded-lg border border-line bg-surface p-5 shadow-e1"
    >
      <h3 id="sentinel-evidence" className="text-md font-semibold">
        {t("evidence.title")}
      </h3>
      <ol aria-labelledby="sentinel-evidence" className="mt-3 space-y-3">
        {sorted.map((item, i) => (
          <li key={i} className="flex gap-3 text-sm">
            <time
              className="tabular w-12 shrink-0 text-fg-subtle"
              dateTime={new Date(item.ts).toISOString()}
            >
              {formatClock(item.ts, locale)}
            </time>
            <span className="min-w-0 space-y-0.5">
              <span className="block text-fg">{l(item.claim)}</span>
              {item.eventId && (
                <span className="block text-xs text-fg-subtle">
                  <bdi dir="ltr" className="font-mono">
                    {item.eventId}
                  </bdi>
                </span>
              )}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
