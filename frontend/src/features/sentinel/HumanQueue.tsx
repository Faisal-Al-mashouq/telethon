"use client";

import { UserRound } from "lucide-react";
import { Chip } from "@/components/ui/Chip";
import { useT } from "@/i18n/I18nProvider";
import { ruleLabelKey } from "./select";
import type { PreCaseSummary } from "./types";

const SHOWN = 6;

/**
 * Pre-cases Sentinel couldn't close on its own: they wait here for a reviewer. `items` is the
 * newest few the snapshot carries; `total` is everyone waiting (counters.escalated).
 */
export function HumanQueue({
  items,
  total = items.length,
}: {
  items: PreCaseSummary[];
  total?: number;
}) {
  const t = useT("sentinel");
  if (items.length === 0) return null;
  const count = Math.max(total, items.length);
  const rest = count - Math.min(items.length, SHOWN);

  return (
    <section
      aria-labelledby="sentinel-human"
      className="rounded-lg border border-line bg-surface shadow-e1"
    >
      <div className="flex items-baseline justify-between gap-2 border-b border-line px-4 py-2.5">
        <h2 id="sentinel-human" className="text-sm font-semibold">
          {t("human.title")}
        </h2>
        <span className="tabular text-xs font-medium text-warning-fg">
          {count}
        </span>
      </div>
      <p className="px-4 pt-2.5 text-xs text-fg-muted">{t("human.intro")}</p>
      <ul
        aria-labelledby="sentinel-human"
        className="divide-y divide-line px-1 py-1"
      >
        {items.slice(0, SHOWN).map((pc) => (
          <li key={pc.id} className="flex items-start gap-2.5 px-3 py-2">
            <UserRound
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-fg-subtle"
            />
            <span className="min-w-0 flex-1 space-y-0.5">
              <span className="flex items-center justify-between gap-2">
                <span dir="ltr" className="tabular text-sm font-medium text-fg">
                  {pc.msisdnMasked}
                </span>
                {pc.escalationReason && (
                  <Chip tone="warning">
                    {t(`human.reason.${pc.escalationReason}`)}
                  </Chip>
                )}
              </span>
              <span className="block truncate text-xs text-fg-muted">
                {t(ruleLabelKey(pc.ruleId))}
              </span>
            </span>
          </li>
        ))}
      </ul>
      <p className="flex justify-between gap-2 border-t border-line px-4 py-2 text-xs text-fg-subtle">
        <span>{t("human.messaged")}</span>
        {rest > 0 && (
          <span className="tabular">{t("human.more", { count: rest })}</span>
        )}
      </p>
    </section>
  );
}
