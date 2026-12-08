"use client";

import { useId } from "react";
import { AiTag } from "@/components/domain/AiTag";
import { aggregators } from "@/data/fixtures";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { formatNumber } from "@/lib/format";
import type { OwnerShare } from "./select";

/**
 * Who has to fix the open cases. One hue on a shared scale: each bar is a share of the same
 * total, so the rows compare by length and the owner is named in text, never by colour alone.
 */
export function OwnerSplit({ shares }: { shares: OwnerShare[] }) {
  const t = useT("overview");
  const l = useL();
  const { locale } = useLocale();
  const headingId = useId();
  const total = shares.reduce((sum, s) => sum + s.count, 0);

  return (
    <section
      aria-labelledby={headingId}
      className="space-y-3 rounded-xl border border-line bg-surface px-4 pt-3.5 pb-4 shadow-e1"
    >
      <header className="space-y-1">
        <div className="flex items-center justify-between gap-4">
          <h2 id={headingId} className="text-sm font-semibold">
            {t("owners.heading")}
          </h2>
          {total > 0 && (
            <span className="tabular text-xs text-fg-subtle">
              {t("owners.total", { count: total })}
            </span>
          )}
        </div>
        <p className="flex items-center gap-1.5 text-xs text-fg-subtle">
          <AiTag />
          {t("owners.note")}
        </p>
      </header>

      {total === 0 ? (
        <p className="pb-2 text-sm text-fg-muted">{t("owners.empty")}</p>
      ) : (
        <ul className="space-y-2.5">
          {shares.map((share) => {
            const name = t(`owners.${share.owner}`);
            const label = t("owners.share", {
              owner: name,
              count: formatNumber(share.count, locale),
              total: formatNumber(total, locale),
            });
            return (
              <li
                key={share.owner}
                className="grid grid-cols-[7.5rem_minmax(0,1fr)_2rem] items-center gap-x-3"
              >
                <span className="truncate text-sm text-fg-muted">{name}</span>
                <div
                  role="meter"
                  aria-label={label}
                  aria-valuemin={0}
                  aria-valuemax={total}
                  aria-valuenow={share.count}
                  title={label}
                  className="flex h-2 overflow-hidden rounded-full bg-sunk"
                >
                  <div
                    className="rounded-full bg-accent"
                    style={{ width: `${(share.count / total) * 100}%` }}
                  />
                </div>
                <span className="tabular text-end text-sm text-fg">
                  {formatNumber(share.count, locale)}
                </span>
                {share.aggregators && share.aggregators.length > 0 && (
                  <p className="col-start-2 col-end-4 mt-1 flex flex-wrap gap-x-3 text-xs text-fg-subtle">
                    {share.aggregators.map((a) => (
                      <span key={a.id}>
                        {l(aggregators[a.id].name)}{" "}
                        <span className="tabular text-fg-muted">
                          {formatNumber(a.count, locale)}
                        </span>
                      </span>
                    ))}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
