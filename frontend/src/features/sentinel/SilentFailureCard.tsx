"use client";

import { CreditCard, RadioTower, WifiOff } from "lucide-react";
import { useLocale, useT } from "@/i18n/I18nProvider";
import { formatNumber } from "@/lib/format";
import { isolate } from "./format";
import type { SentinelIncident } from "./types";

/** For SIL-01: the three facts that make a line silently broken, and the credit that comes with the fix. */
export function SilentFailureCard({
  incident,
}: {
  incident: SentinelIncident;
}) {
  const t = useT("sentinel");
  const tc = useT("common");
  const { locale } = useLocale();
  if (incident.ruleId !== "SIL-01") return null;
  const plan = incident.cohort.planFamily ?? "";
  const apn = incident.cohort.apnProfile ?? "";
  const wrap = locale === "ar" ? isolate : (s: string) => s;
  const facts = [
    { icon: CreditCard, text: t("silent.paying") },
    { icon: RadioTower, text: t("silent.attached") },
    { icon: WifiOff, text: t("silent.sessions"), alert: true },
  ];

  return (
    <section
      aria-labelledby="sentinel-silent"
      className="rounded-lg border border-line bg-surface p-5 shadow-e1"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="sentinel-silent" className="text-md font-semibold">
          {t("silent.title")}
        </h3>
        <span className="tabular text-sm font-medium text-fg">
          {tc("customers", { count: incident.blastRadius })}
        </span>
      </div>
      <p className="mt-1 text-sm text-fg-muted">{t("silent.intro")}</p>
      <p className="mt-3 text-sm font-medium">
        {t("silent.cohort", { plan: wrap(plan), apn: wrap(apn) })}
      </p>
      <ul className="mt-3 grid grid-cols-3 gap-3">
        {facts.map(({ icon: Icon, text, alert }) => (
          <li
            key={text}
            className="flex items-center gap-2 rounded-md border border-line px-3 py-2 text-sm"
          >
            <Icon
              aria-hidden="true"
              className={
                alert ? "size-4 text-warning-fg" : "size-4 text-success-fg"
              }
            />
            {text}
          </li>
        ))}
      </ul>
      {incident.remediation.creditSar != null && (
        <p className="mt-3 text-sm text-fg-muted">
          {t("silent.credit", {
            amount: formatNumber(incident.remediation.creditSar, locale),
          })}
        </p>
      )}
    </section>
  );
}
