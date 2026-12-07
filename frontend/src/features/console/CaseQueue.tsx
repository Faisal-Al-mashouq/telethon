"use client";

import { Layers } from "lucide-react";
import { useEffect, useRef, type KeyboardEvent } from "react";
import { AiTag } from "@/components/domain/AiTag";
import { OwnerChip } from "@/components/domain/OwnerChip";
import { SlaTimer } from "@/components/domain/SlaTimer";
import { Chip } from "@/components/ui/Chip";
import { Switch } from "@/components/ui/Switch";
import { scenarios } from "@/data/scenarios";
import type { QueueEntry } from "@/data/selectors";
import type { DemoData } from "@/data/state";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { formatClock } from "@/lib/format";
import { useDemo } from "@/store/demo";

export interface CaseQueueProps {
  data: DemoData;
  entries: QueueEntry[];
  decided: QueueEntry[];
  selectedId: string;
  onSelect: (caseId: string) => void;
  now: number;
}

// J and K are left to the console's screen-wide shortcut, so they obey the shortcuts switch and
// move across both lists the same way wherever focus is.
const NEXT = new Set(["ArrowDown"]);
const PREV = new Set(["ArrowUp"]);

/** Cases waiting on L1 or L2, least time left first, plus what was decided today. */
export function CaseQueue({
  data,
  entries,
  decided,
  selectedId,
  onSelect,
  now,
}: CaseQueueProps) {
  const t = useT("console");
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <h2 className="px-5 pt-5 pb-3 text-lg font-semibold tracking-tight">
        {t("queue.heading")}{" "}
        <span className="tabular ms-1 text-sm font-medium text-fg-subtle">
          {entries.length}
        </span>
      </h2>
      <div className="relative min-h-0 flex-1 overflow-y-auto px-2.5 pb-4">
        {entries.length === 0 ? (
          <div className="px-3 py-10 text-center">
            <p className="text-base font-medium">{t("queue.emptyTitle")}</p>
            <p className="mx-auto mt-1 max-w-[16rem] text-sm text-fg-subtle">
              {t("queue.emptyBody")}
            </p>
          </div>
        ) : (
          <QueueList
            label={t("queue.label")}
            data={data}
            entries={entries}
            selectedId={selectedId}
            onSelect={onSelect}
            now={now}
          />
        )}
        {decided.length > 0 && (
          <>
            <h2 className="px-3 pt-6 pb-2 text-xs font-medium text-fg-subtle">
              {t("queue.decided")}{" "}
              <span className="tabular ms-0.5">{decided.length}</span>
            </h2>
            <QueueList
              label={t("queue.decided")}
              data={data}
              entries={decided}
              selectedId={selectedId}
              onSelect={onSelect}
              now={now}
              decided
            />
          </>
        )}
      </div>
      <ShortcutsFooter />
    </div>
  );
}

/** How to move through the queue, and the switch that turns the letter shortcuts off. */
function ShortcutsFooter() {
  const t = useT("console");
  const on = useDemo((s) => s.shortcuts);
  const setOn = useDemo((s) => s.setShortcuts);
  return (
    <div className="flex items-center gap-2 px-5 py-3 text-xs text-fg-subtle">
      <span className="min-w-0 flex-1 truncate">{t("queue.keys")}</span>
      <Switch
        checked={on}
        onChange={setOn}
        label={t("queue.shortcutsToggle")}
      />
    </div>
  );
}

function QueueList({
  label,
  data,
  entries,
  selectedId,
  onSelect,
  now,
  decided = false,
}: {
  label: string;
  data: DemoData;
  entries: QueueEntry[];
  selectedId: string;
  onSelect: (id: string) => void;
  now: number;
  decided?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const index = entries.findIndex((e) => e.leadCaseId === selectedId);

  useEffect(() => {
    if (index < 0) return;
    ref.current
      ?.querySelector(`[data-case="${selectedId}"]`)
      ?.scrollIntoView?.({ block: "nearest" });
  }, [index, selectedId]);

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    let next = -1;
    if (NEXT.has(e.key)) next = Math.min(index + 1, entries.length - 1);
    else if (PREV.has(e.key)) next = Math.max(index - 1, 0);
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = entries.length - 1;
    else return;
    e.preventDefault();
    if (next >= 0 && entries[next]) onSelect(entries[next].leadCaseId);
  }

  return (
    <div
      ref={ref}
      role="listbox"
      aria-label={label}
      tabIndex={0}
      aria-activedescendant={index >= 0 ? `q-${selectedId}` : undefined}
      onKeyDown={onKeyDown}
      className={cn(
        "group/list space-y-0.5 rounded-lg",
        // The ring sits on the selected row; a list without one rings itself.
        index >= 0
          ? "focus-visible:outline-none"
          : "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
      )}
    >
      {entries.map((entry) => (
        <QueueRow
          key={entry.leadCaseId}
          data={data}
          entry={entry}
          selected={entry.leadCaseId === selectedId}
          onSelect={onSelect}
          now={now}
          decided={decided}
        />
      ))}
    </div>
  );
}

function QueueRow({
  data,
  entry,
  selected,
  onSelect,
  now,
  decided,
}: {
  data: DemoData;
  entry: QueueEntry;
  selected: boolean;
  onSelect: (id: string) => void;
  now: number;
  decided: boolean;
}) {
  const t = useT("console");
  const tc = useT("common");
  const l = useL();
  const { locale } = useLocale();
  const lead = data.cases[entry.leadCaseId];
  const investigating = entry.stage === "investigating";
  const verdict = lead.verdict;
  const decidedAt = lead.actions.at(-1)?.at;

  return (
    <div
      id={`q-${entry.leadCaseId}`}
      role="option"
      aria-selected={selected}
      data-case={entry.leadCaseId}
      onClick={() => onSelect(entry.leadCaseId)}
      className={cn(
        "relative cursor-pointer rounded-lg px-3 py-2.5 transition-colors duration-150",
        selected
          ? "bg-selected shadow-e1 group-focus-visible/list:outline-2 group-focus-visible/list:outline-offset-1 group-focus-visible/list:outline-accent"
          : "hover:bg-sunk",
      )}
    >
      <div className="flex items-baseline justify-between gap-3">
        <p
          className={cn(
            "min-w-0 truncate text-base font-medium",
            decided ? "text-fg-muted" : "text-fg",
          )}
        >
          {l(scenarios[entry.scenarioId].title)}
        </p>
        {decided ? (
          decidedAt !== undefined && (
            <time className="tabular shrink-0 text-xs text-fg-subtle">
              {formatClock(decidedAt, locale)}
            </time>
          )
        ) : (
          <SlaTimer
            dueAt={entry.slaDueAt}
            now={now}
            className="shrink-0 text-xs"
          />
        )}
      </div>
      <div className="mt-1 flex min-w-0 items-center gap-2.5 text-xs text-fg-subtle">
        {investigating ? (
          <span className="inline-flex items-center gap-1.5 text-accent-fg">
            <span
              aria-hidden="true"
              className="size-1.5 animate-pulse rounded-full bg-accent motion-reduce:animate-none"
            />
            {t("queue.investigating")}
          </span>
        ) : decided ? (
          <Chip
            plain
            dot
            tone={
              entry.stage === "fixed"
                ? "success"
                : entry.stage === "rejected"
                  ? "danger"
                  : "neutral"
            }
          >
            {tc(`stage.${entry.stage}`)}
          </Chip>
        ) : (
          <>
            <OwnerChip
              quiet
              owner={verdict.owner}
              aggregatorId={verdict.aggregatorId}
              className="min-w-0"
            />
            <AiTag confidence={verdict.confidence} />
          </>
        )}
        {entry.kind === "incident" && (
          <span className="inline-flex shrink-0 items-center gap-1">
            <Layers aria-hidden="true" className="size-3" />
            <span className="sr-only">{t("queue.incident")}</span>
            {tc("customers", { count: entry.customerCount })}
          </span>
        )}
      </div>
    </div>
  );
}
