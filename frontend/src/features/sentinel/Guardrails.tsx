"use client";

import { ShieldCheck } from "lucide-react";
import { useT } from "@/i18n/I18nProvider";

const items = [
  "metadata",
  "pseudonyms",
  "partner",
  "cap",
  "reversible",
  "cohort",
  "cell",
  "retention",
  "regulation",
] as const;

/** What Sentinel will and won't do, stated where the person approving can see it (DESIGN.md §11). */
export function Guardrails() {
  const t = useT("sentinel");
  return (
    <section
      aria-labelledby="sentinel-guardrails"
      className="rounded-lg border border-line bg-surface p-5 shadow-e1"
    >
      <h2 id="sentinel-guardrails" className="text-md font-semibold">
        {t("guardrails.title")}
      </h2>
      <ul aria-labelledby="sentinel-guardrails" className="mt-3 space-y-2.5">
        {items.map((key) => (
          <li key={key} className="flex gap-2.5 text-sm text-fg">
            <ShieldCheck
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-success-fg"
            />
            {t(`guardrails.items.${key}`)}
          </li>
        ))}
      </ul>
    </section>
  );
}
