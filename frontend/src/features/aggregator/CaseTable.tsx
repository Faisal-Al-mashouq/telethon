"use client";

import { TimerOff } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { SlaTimer } from "@/components/domain/SlaTimer";
import { Chip } from "@/components/ui/Chip";
import { people } from "@/data/fixtures";
import { scenarios } from "@/data/scenarios";
import type { AggregatorCase } from "@/data/types";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import {
  formatDuration,
  formatNumber,
  formatRelative,
  formatWhen,
} from "@/lib/format";
import { AggStatusChip } from "./AggStatusChip";
import { REMINDER_MARKS, SlaProgress } from "./SlaProgress";
import { fixMessage } from "./select";

const th =
  "px-3 py-2 text-start text-xs font-semibold whitespace-nowrap text-fg-muted first:ps-5 last:pe-5";
const td = "px-3 py-3 align-middle first:ps-5 last:pe-5";

/** Open cases, least time left first. Each row opens the case. */
export function OpenCases({
  cases,
  now,
}: {
  cases: AggregatorCase[];
  now: number;
}) {
  const t = useT("aggregator");
  const { locale } = useLocale();
  return (
    <Table
      label={t("list.openLabel")}
      columns={[
        t("list.columns.case"),
        t("list.columns.status"),
        t("list.columns.customers"),
        t("list.columns.received"),
        t("list.columns.reminders"),
        t("list.columns.timeLeft"),
      ]}
    >
      {cases.map((ac) => (
        <Row key={ac.id}>
          <CaseCell ac={ac} />
          <td className={td}>
            <AggStatusChip status={ac.status} />
          </td>
          <td className={cn(td, "tabular text-base")}>
            {formatNumber(ac.customerCount, locale)}
          </td>
          <td className={cn(td, "tabular text-sm text-fg-muted")}>
            <time dateTime={new Date(ac.sentAt).toISOString()}>
              {formatWhen(ac.sentAt, now, locale)}
            </time>
          </td>
          <td className={cn(td, "tabular text-sm text-fg-muted")}>
            {t("list.reminders", {
              sent: ac.remindersSent,
              total: REMINDER_MARKS.length,
            })}
          </td>
          <td className={cn(td, "w-56")}>
            <div className="space-y-1.5">
              <SlaTimer dueAt={ac.slaDueAt} now={now} icon />
              <SlaProgress sentAt={ac.sentAt} dueAt={ac.slaDueAt} now={now} />
            </div>
          </td>
        </Row>
      ))}
    </Table>
  );
}

/** Fixed cases, newest first: how long each took and who posted the fix. */
export function FixedCases({
  cases,
  now,
}: {
  cases: AggregatorCase[];
  now: number;
}) {
  const t = useT("aggregator");
  const l = useL();
  const { locale } = useLocale();
  return (
    <Table
      label={t("list.fixedLabel")}
      columns={[
        t("list.columns.case"),
        t("list.columns.customers"),
        t("list.columns.received"),
        t("list.columns.fixedIn"),
        t("list.columns.fixedBy"),
      ]}
    >
      {cases.map((ac) => {
        const stoppedAt = ac.stoppedAt ?? ac.sentAt;
        const late = stoppedAt > ac.slaDueAt;
        const by = fixMessage(ac)?.author;
        return (
          <Row key={ac.id}>
            <CaseCell ac={ac} />
            <td className={cn(td, "tabular text-base")}>
              {formatNumber(ac.customerCount, locale)}
            </td>
            <td className={cn(td, "text-sm text-fg-muted")}>
              <time dateTime={new Date(ac.sentAt).toISOString()}>
                {formatRelative(ac.sentAt, now, locale)}
              </time>
            </td>
            <td className={td}>
              <span className="flex flex-wrap items-center gap-2">
                <span className="tabular inline-flex items-center gap-1 text-sm text-fg">
                  <TimerOff
                    aria-hidden="true"
                    className="size-3.5 text-fg-subtle"
                  />
                  {t("list.fixedIn", {
                    time: formatDuration(stoppedAt - ac.sentAt, locale),
                  })}
                </span>
                <Chip tone={late ? "danger" : "success"}>
                  {late ? t("list.late") : t("list.onTime")}
                </Chip>
              </span>
            </td>
            <td className={cn(td, "text-sm text-fg-muted")}>
              {by && (people[by] ? l(people[by].name) : by)}
            </td>
          </Row>
        );
      })}
    </Table>
  );
}

function Table({
  label,
  columns,
  children,
}: {
  label: string;
  columns: string[];
  children: ReactNode;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-line bg-surface shadow-e1">
      <table aria-label={label} className="w-full border-collapse">
        <thead className="border-b border-line bg-sunk">
          <tr>
            {columns.map((c) => (
              <th key={c} scope="col" className={th}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  );
}

function Row({ children }: { children: ReactNode }) {
  return (
    <tr className="relative transition-colors duration-150 focus-within:bg-sunk hover:bg-sunk">
      {children}
    </tr>
  );
}

/** Id and scenario; the link stretches over the whole row. */
function CaseCell({ ac }: { ac: AggregatorCase }) {
  const l = useL();
  const { locale } = useLocale();
  return (
    <td className={cn(td, "max-w-md")}>
      <Link
        href={`/${locale}/aggregator/cases/${ac.id}`}
        className="block rounded-sm outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:rounded-sm focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-accent"
      >
        <span dir="ltr" className="font-mono text-xs text-fg-subtle">
          {ac.id}
        </span>
        <span className="block truncate text-base font-medium text-fg">
          {l(scenarios[ac.scenarioId].title)}
        </span>
      </Link>
    </td>
  );
}
