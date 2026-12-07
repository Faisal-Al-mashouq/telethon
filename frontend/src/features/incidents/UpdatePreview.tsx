"use client";

import { SearchCheck, Wrench } from "lucide-react";
import type { ReactNode } from "react";
import { Chip } from "@/components/ui/Chip";
import { scenarios } from "@/data/scenarios";
import type { DemoData } from "@/data/state";
import type { Incident, Locale } from "@/data/types";
import { useLocale, useT } from "@/i18n/I18nProvider";
import { dirOf } from "@/i18n/config";
import { formatClock } from "@/lib/format";
import { languageCounts, sentCount } from "./select";

type Kind = "ack" | "fixed";

/** The exact words each customer gets, side by side in English and Arabic. */
export function UpdatePreview({
  data,
  incident,
}: {
  data: DemoData;
  incident: Incident;
}) {
  const t = useT("incident");
  const scenario = scenarios[incident.scenarioId];
  const counts = languageCounts(data, incident);
  const rejected = data.cases[incident.caseIds[0]]?.stage === "rejected";

  return (
    <section
      aria-labelledby="updates-heading"
      className="rounded-lg border border-line bg-surface p-5 shadow-e1"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="updates-heading" className="text-md font-semibold">
          {t("updates.heading")}
        </h2>
        <p className="text-sm text-fg-muted">{t("updates.intro")}</p>
      </div>
      <div className="mt-4 space-y-5">
        <Message
          kind="ack"
          icon={<SearchCheck />}
          text={scenario.customerAck}
          counts={counts}
          data={data}
          incident={incident}
          rejected={rejected}
        />
        <Message
          kind="fixed"
          icon={<Wrench />}
          text={scenario.customerUpdate}
          counts={counts}
          data={data}
          incident={incident}
          rejected={rejected}
        />
      </div>
    </section>
  );
}

function Message({
  kind,
  icon,
  text,
  counts,
  data,
  incident,
  rejected,
}: {
  kind: Kind;
  icon: ReactNode;
  text: Record<Locale, string>;
  counts: Record<Locale, number>;
  data: DemoData;
  incident: Incident;
  rejected: boolean;
}) {
  const t = useT("incident");
  const { locale } = useLocale();
  const sent = sentCount(data, incident, kind);
  const ids = new Set(incident.caseIds);
  const lastAt = data.notifications
    .filter((n) => n.kind === kind && ids.has(n.caseId))
    .reduce((at, n) => Math.max(at, n.at), 0);
  const order: Locale[] = locale === "ar" ? ["ar", "en"] : ["en", "ar"];

  let status: ReactNode;
  if (sent > 0) {
    status = (
      <span className="inline-flex items-center gap-2">
        <Chip tone="success" dot>
          {t("updates.sentTo", { count: sent })}
        </Chip>
        <time
          className="tabular text-xs text-fg-subtle"
          dateTime={new Date(lastAt).toISOString()}
        >
          {formatClock(lastAt, locale)}
        </time>
      </span>
    );
  } else if (rejected) {
    status = <Chip tone="neutral">{t("updates.notSent")}</Chip>;
  } else {
    status = (
      <span className="inline-flex items-center gap-2">
        <Chip tone="warning" dot>
          {t("updates.preview")}
        </Chip>
        <span className="text-xs text-fg-muted">
          {t(
            kind === "ack"
              ? "updates.sendsAfterApproval"
              : "updates.sendsAfterFix",
          )}
        </span>
      </span>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-base font-semibold [&_svg]:size-4 [&_svg]:text-fg-muted">
          {icon}
          {t(`updates.${kind}`)}
          <span className="text-sm font-normal text-fg-muted">
            {t(kind === "ack" ? "updates.ackWhen" : "updates.fixedWhen")}
          </span>
        </h3>
        {status}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-3">
        {order.map((lang) => (
          <figure
            key={lang}
            data-sent={sent > 0 || undefined}
            className="flex flex-col rounded-md border border-line bg-sunk p-3 data-[sent]:bg-surface"
          >
            <figcaption className="text-xs font-medium text-fg-muted">
              {`${t(`updates.lang.${lang}`)} · ${t("updates.langCount", { count: counts[lang] })}`}
            </figcaption>
            <p
              lang={lang}
              dir={dirOf(lang)}
              className="mt-2 text-base text-pretty text-fg"
            >
              {text[lang]}
            </p>
          </figure>
        ))}
      </div>
    </div>
  );
}
