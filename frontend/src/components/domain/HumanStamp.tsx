"use client";

import { people } from "@/data/fixtures";
import { useL, useLocale } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { formatClock } from "@/lib/format";

function initials(name: string) {
  const parts = name.split(/\s+/).filter(Boolean);
  return (
    (parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")
  ).toUpperCase();
}

/** Who did something, and when. Every human action in CaseRelay shows one. */
export function HumanStamp({
  by,
  at,
  className,
}: {
  by: string;
  at: number;
  className?: string;
}) {
  const l = useL();
  const { locale } = useLocale();
  const person = people[by];
  const name = person ? l(person.name) : by;
  return (
    <span
      className={cn(
        "inline-flex min-w-0 items-center gap-1.5 text-sm text-fg-muted",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="grid size-5 shrink-0 place-items-center rounded-full bg-sunk text-[10px] font-semibold text-fg-muted ring-1 ring-line"
      >
        {initials(person?.name.en ?? by)}
      </span>
      <span className="truncate font-medium text-fg">{name}</span>
      <span aria-hidden="true">·</span>
      <time className="tabular shrink-0" dateTime={new Date(at).toISOString()}>
        {formatClock(at, locale)}
      </time>
    </span>
  );
}
