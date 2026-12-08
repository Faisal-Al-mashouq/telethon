"use client";

import { Store } from "lucide-react";
import { Chip, type Tone } from "@/components/ui/Chip";
import { aggregators } from "@/data/fixtures";
import { listingPause, type ListingStatus } from "@/data/listing";
import type { DemoData } from "@/data/state";
import type { Incident } from "@/data/types";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { formatWhen } from "@/lib/format";

const statusTone: Record<ListingStatus, Tone> = {
  paused: "warning",
  verifying: "accent",
  on_sale: "success",
};

/** The paused listing as a shopper meets it: the product, who it is from, and whether it sells. */
export function StorefrontCard({
  data,
  incident,
  now,
}: {
  data: DemoData;
  incident: Incident;
  now: number;
}) {
  const t = useT("incident");
  const l = useL();
  const { locale } = useLocale();
  const lead = data.cases[incident.caseIds[0]];
  const pause = lead ? listingPause(data, lead, now) : undefined;
  if (!pause) return null;
  const aggregator = aggregators[pause.aggregatorId];
  const name = aggregator ? l(aggregator.name) : pause.aggregatorId;
  const changes = [
    { key: "paused", at: pause.pausedAt },
    { key: "fixPosted", at: pause.fixPostedAt },
    { key: "reopened", at: pause.reopenedAt },
  ] as const;

  return (
    <section
      aria-labelledby="storefront-heading"
      className="rounded-lg border border-line bg-surface p-5 shadow-e1"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="storefront-heading" className="text-md font-semibold">
          {t("storefront.heading")}
        </h2>
        <Chip tone={statusTone[pause.status]} dot size="md">
          {t(`storefront.status.${pause.status}`)}
        </Chip>
      </div>
      <div className="mt-4 space-y-4">
        <div className="flex gap-3 rounded-md border border-line bg-sunk px-3 py-2.5">
          <Store
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0 text-fg-muted"
          />
          <div className="min-w-0 space-y-0.5">
            <p className="text-base font-semibold text-pretty text-fg">
              {l(pause.product)}
            </p>
            <p className="text-sm text-fg-muted">
              {t("storefront.from", { aggregator: name })}
            </p>
          </div>
        </div>

        <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2 text-base">
          {changes.map(
            ({ key, at }) =>
              at !== undefined && (
                <div key={key} className="contents">
                  <dt className="text-sm text-fg-muted">
                    {t(`storefront.change.${key}`)}
                  </dt>
                  <dd className="text-fg">
                    <time
                      className="tabular"
                      dateTime={new Date(at).toISOString()}
                    >
                      {formatWhen(at, now, locale)}
                    </time>
                  </dd>
                </div>
              ),
          )}
        </dl>

        <p className="text-sm text-pretty text-fg-muted">
          {t(`storefront.body.${pause.status}`, { aggregator: name })}
        </p>
        {pause.status !== "paused" && (
          <p className="text-xs text-pretty text-fg-subtle">
            {t("storefront.simulated")}
          </p>
        )}
      </div>
    </section>
  );
}
