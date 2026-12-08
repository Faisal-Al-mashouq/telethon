"use client";

import { ShieldCheck } from "lucide-react";
import { useT } from "@/i18n/I18nProvider";

/** Today's all-clear in one row, so the history beside it gets the room. */
export function AllClearCompact({ precases }: { precases: number }) {
  const t = useT("sentinel");
  return (
    <div
      role="status"
      className="flex min-h-14 items-center gap-3 rounded-lg border border-success-line bg-success-soft px-4 py-2.5"
    >
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-surface text-success-fg">
        <ShieldCheck aria-hidden="true" className="size-4.5" />
      </span>
      <p className="tabular min-w-0 text-sm text-fg">
        <span className="font-semibold text-success-fg">
          {t("allClear.today")}
        </span>
        <span aria-hidden="true" className="px-1.5 text-fg-subtle">
          ·
        </span>
        <span className="text-fg-muted">
          {precases > 0
            ? t("allClear.handledToday", { count: precases })
            : t("allClear.noneToday")}
        </span>
      </p>
    </div>
  );
}
