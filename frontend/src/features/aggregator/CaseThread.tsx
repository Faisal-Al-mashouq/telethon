"use client";

import { Bell, Bot, CircleCheck, UserRound } from "lucide-react";
import { AiTag } from "@/components/domain/AiTag";
import { people } from "@/data/fixtures";
import type { ThreadMessage } from "@/data/types";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { formatClock } from "@/lib/format";

const icons = {
  soob: UserRound,
  aggregator: UserRound,
  agent: Bot,
  system: Bell,
};

const iconStyles = {
  soob: "border-accent-line bg-accent-soft text-accent-fg",
  aggregator: "border-agg-line bg-agg-soft text-agg-fg",
  agent: "border-agg-line bg-agg-soft text-agg-fg",
  system: "border-line bg-sunk text-fg-subtle",
};

/** Everything said on the case, oldest first: Soob's hand-off, reminders, the agent and the fix. */
export function CaseThread({ thread }: { thread: ThreadMessage[] }) {
  const t = useT("aggregator");
  const l = useL();
  const { locale } = useLocale();
  const messages = [...thread].sort((a, b) => a.at - b.at);
  return (
    <ol aria-label={t("thread.label")} className="relative space-y-4">
      {messages.map((m, i) => {
        const fix = m.kind === "fix";
        const Icon = fix ? CircleCheck : icons[m.from];
        const person = people[m.author];
        return (
          <li
            key={m.id}
            data-from={m.from}
            data-kind={m.kind}
            className="relative flex gap-3"
          >
            {i < messages.length - 1 && (
              <span
                aria-hidden="true"
                className="absolute start-3.5 top-8 -bottom-4 w-px bg-line"
              />
            )}
            <span
              aria-hidden="true"
              className={cn(
                "relative grid size-7 shrink-0 place-items-center rounded-full border",
                fix
                  ? "border-success-line bg-success-soft text-success-fg"
                  : iconStyles[m.from],
              )}
            >
              <Icon className="size-3.5" />
            </span>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                <span className="font-semibold text-fg">
                  {person ? l(person.name) : m.author}
                </span>
                <span className="text-fg-muted">
                  {t(`thread.role.${m.from}`)}
                </span>
                {m.from === "agent" && <AiTag confidence={m.confidence} />}
                <time
                  className="tabular ms-auto text-xs text-fg-subtle"
                  dateTime={new Date(m.at).toISOString()}
                >
                  {formatClock(m.at, locale)}
                </time>
              </div>
              {m.kind && (
                <p
                  className={cn(
                    "text-xs font-medium",
                    fix ? "text-success-fg" : "text-fg-subtle",
                  )}
                >
                  {t(`thread.kind.${m.kind}`)}
                </p>
              )}
              <p
                className={cn(
                  "text-base [overflow-wrap:anywhere] break-words text-fg",
                  fix &&
                    "rounded-md border border-success-line bg-success-soft px-3 py-2",
                )}
              >
                {l(m.body)}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
