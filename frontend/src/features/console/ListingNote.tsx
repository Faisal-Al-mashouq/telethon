"use client";

import { Store } from "lucide-react";
import { listingPause } from "@/data/listing";
import type { DemoData } from "@/data/state";
import type { Case } from "@/data/types";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { formatWhen } from "@/lib/format";

/** What the approval did to the storefront: the one product it paused, and where that stands. */
export function ListingNote({
  data,
  kase,
  now,
}: {
  data: DemoData;
  kase: Case;
  now: number;
}) {
  const t = useT("console");
  const l = useL();
  const { locale } = useLocale();
  const pause = listingPause(data, kase, now);
  if (!pause) return null;
  const changedAt = pause.reopenedAt ?? pause.fixPostedAt ?? pause.pausedAt;
  return (
    <div className="flex gap-2 border-t border-line pt-2.5">
      <Store
        aria-hidden="true"
        className="mt-0.5 size-4 shrink-0 text-fg-muted"
      />
      <div className="min-w-0 space-y-0.5">
        <p className="font-medium text-pretty">{l(pause.product)}</p>
        <p className="text-pretty text-fg-muted">
          {t(`listing.${pause.status}`, {
            time: formatWhen(changedAt, now, locale),
          })}
        </p>
        {pause.status !== "paused" && (
          <p className="text-xs text-pretty text-fg-subtle">
            {t("listing.simulated")}
          </p>
        )}
      </div>
    </div>
  );
}
