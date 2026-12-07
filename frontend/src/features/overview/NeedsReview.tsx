"use client";

import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { useId } from "react";
import { AiTag } from "@/components/domain/AiTag";
import { OwnerChip } from "@/components/domain/OwnerChip";
import { SlaTimer } from "@/components/domain/SlaTimer";
import { scenarios } from "@/data/scenarios";
import type { QueueEntry } from "@/data/selectors";
import type { DemoData } from "@/data/state";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";

/** The cases waiting on the reviewer, least time left first, each opening in the console. */
export function NeedsReview({
  data,
  entries,
  total,
  now,
}: {
  data: DemoData;
  entries: QueueEntry[];
  /** Everything waiting for review, of which `entries` are the most urgent. */
  total: number;
  now: number;
}) {
  const t = useT("overview");
  const { locale } = useLocale();
  const headingId = useId();

  return (
    <section
      aria-labelledby={headingId}
      className="rounded-xl border border-line"
    >
      <header className="flex items-center justify-between gap-4 px-4 pt-3.5 pb-2.5">
        <h2 id={headingId} className="text-sm font-semibold">
          {t("review.heading")}
        </h2>
        {total > 0 && (
          <Link
            href={`/${locale}/console`}
            className="inline-flex items-center gap-1 text-xs text-fg-muted hover:text-fg"
          >
            {t("review.all", { count: total })}
            <ArrowUpRight
              aria-hidden="true"
              className="size-3.5 rtl:-scale-x-100"
            />
          </Link>
        )}
      </header>
      {entries.length === 0 ? (
        <p className="px-4 pt-2 pb-6 text-sm text-fg-muted">
          {t("review.empty")}
        </p>
      ) : (
        <ul
          aria-label={t("review.label")}
          className="divide-y divide-line border-t border-line"
        >
          {entries.map((entry) => (
            <Row key={entry.leadCaseId} data={data} entry={entry} now={now} />
          ))}
        </ul>
      )}
    </section>
  );
}

function Row({
  data,
  entry,
  now,
}: {
  data: DemoData;
  entry: QueueEntry;
  now: number;
}) {
  const tc = useT("common");
  const l = useL();
  const { locale } = useLocale();
  const { verdict } = data.cases[entry.leadCaseId];

  return (
    <li>
      <Link
        href={`/${locale}/console?case=${entry.leadCaseId}`}
        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 transition-colors hover:bg-sunk"
      >
        <span className="truncate text-sm font-medium text-fg">
          {l(scenarios[entry.scenarioId].title)}
        </span>
        <SlaTimer
          dueAt={entry.slaDueAt}
          now={now}
          className="justify-end text-xs"
        />
        <span className="flex min-w-0 items-center gap-1.5 text-xs text-fg-subtle">
          <span dir="ltr" className="font-mono">
            {entry.incidentId ?? entry.leadCaseId}
          </span>
          {entry.kind === "incident" && (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular">
                {tc("customers", { count: entry.customerCount })}
              </span>
            </>
          )}
        </span>
        <span className="flex items-center justify-end gap-2">
          <OwnerChip
            owner={verdict.owner}
            aggregatorId={verdict.aggregatorId}
            quiet
          />
          <AiTag confidence={verdict.confidence} />
        </span>
      </Link>
    </li>
  );
}
