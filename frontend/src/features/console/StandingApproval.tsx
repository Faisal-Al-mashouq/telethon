"use client";

import { Button } from "@/components/ui/Button";
import { people } from "@/data/fixtures";
import { standingApproval } from "@/data/selectors";
import type { DemoData } from "@/data/state";
import type { Case } from "@/data/types";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { formatClock, formatNumber } from "@/lib/format";
import { useDemo } from "@/store/demo";

/**
 * What one approval keeps doing after the reviewer has moved on: how many later reports it sent
 * to the owner unreviewed, the rule they had to match, and the switch that ends it.
 */
export function StandingApproval({
  data,
  kase,
  className,
}: {
  data: DemoData;
  kase: Case;
  className?: string;
}) {
  const t = useT("console");
  const l = useL();
  const { locale } = useLocale();
  const stopAutoJoin = useDemo((s) => s.stopAutoJoin);
  const standing = standingApproval(data, kase);
  if (!standing) return null;
  const name = (id: string) => (people[id] ? l(people[id].name) : id);
  return (
    <section
      aria-labelledby="standing-heading"
      className={cn(
        "space-y-2 rounded-xl border border-line bg-surface px-5 py-4 shadow-e1",
        className,
      )}
    >
      <h2 id="standing-heading" className="text-sm font-semibold">
        {t("standing.heading")}
      </h2>
      <p className="max-w-3xl text-sm text-fg-muted">
        {t("standing.body", {
          incident: standing.incidentId,
          name: name(standing.by),
        })}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="tabular text-sm font-medium">
          {t("standing.count", {
            count: formatNumber(standing.covered, locale),
          })}
        </p>
        {standing.stopped ? (
          <p role="status" className="text-sm text-warning-fg">
            {t("standing.stopped", {
              name: name(standing.stopped.by),
              time: formatClock(standing.stopped.at, locale),
            })}
          </p>
        ) : (
          <Button size="sm" onClick={() => stopAutoJoin(standing.incidentId)}>
            {t("standing.stop")}
          </Button>
        )}
      </div>
    </section>
  );
}
