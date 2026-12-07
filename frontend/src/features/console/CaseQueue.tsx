"use client";

import { Layers } from "lucide-react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { AiTag } from "@/components/domain/AiTag";
import { OwnerChip } from "@/components/domain/OwnerChip";
import { SlaTimer } from "@/components/domain/SlaTimer";
import { Chip } from "@/components/ui/Chip";
import { scenarios } from "@/data/scenarios";
import {
  filterQueue,
  isFiltering,
  noFilter,
  type QueueEntry,
  type QueueFilter,
} from "@/data/selectors";
import type { DemoData } from "@/data/state";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { formatClock } from "@/lib/format";
import { QueueFilters } from "./QueueFilters";

export interface CaseQueueProps {
  data: DemoData;
  entries: QueueEntry[];
  decided: QueueEntry[];
  selectedId: string;
  onSelect: (caseId: string) => void;
  now: number;
}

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
  const [filter, setFilter] = useState<QueueFilter>(noFilter);
  const filtering = isFiltering(filter);
  const shown = useMemo(
    () => filterQueue(data, entries, filter, now),
    [data, entries, filter, now],
  );
  const shownDecided = useMemo(
    () => filterQueue(data, decided, filter, now),
    [data, decided, filter, now],
  );
  const noMatch =
    filtering &&
    entries.length > 0 &&
    shown.length === 0 &&
    shownDecided.length === 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-baseline justify-between gap-3 px-5 pt-5 pb-3">
        <h2 className="text-lg font-semibold tracking-tight">
          {t("queue.heading")}{" "}
          <span className="tabular ms-1 text-sm font-medium text-fg-subtle">
            {filtering
              ? t("queue.filteredCount", {
                  shown: shown.length,
                  total: entries.length,
                })
              : entries.length}
          </span>
        </h2>
        {filtering && !noMatch && (
          <button
            type="button"
            aria-label={t("queue.clear")}
            onClick={() => setFilter(noFilter)}
            className="text-xs font-medium text-fg-subtle transition-colors hover:text-fg"
          >
            {t("queue.clearShort")}
          </button>
        )}
      </div>
      <QueueFilters value={filter} onChange={setFilter} />
      <div className="relative min-h-0 flex-1 overflow-y-auto px-2.5 pb-4">
        {entries.length === 0 ? (
          <div className="px-3 py-10 text-center">
            <p className="text-base font-medium">{t("queue.emptyTitle")}</p>
            <p className="mx-auto mt-1 max-w-[16rem] text-sm text-fg-subtle">
              {t("queue.emptyBody")}
            </p>
          </div>
        ) : noMatch ? (
          <div className="px-3 py-10 text-center">
            <p className="text-base font-medium">{t("queue.noMatchTitle")}</p>
            <p className="mx-auto mt-1 max-w-[16rem] text-sm text-fg-subtle">
              {t("queue.noMatchBody")}
            </p>
            <button
              type="button"
              onClick={() => setFilter(noFilter)}
              className="mt-4 inline-flex h-7 items-center rounded-full px-3 text-sm font-medium text-accent-fg ring-1 ring-accent-line transition-colors hover:bg-accent-soft"
            >
              {t("queue.clear")}
            </button>
          </div>
        ) : shown.length === 0 ? (
          <p className="px-3 py-4 text-sm text-fg-subtle">
            {t("queue.noMatchTitle")}
          </p>
        ) : (
          <QueueList
            label={t("queue.label")}
            data={data}
            entries={shown}
            selectedId={selectedId}
            onSelect={onSelect}
            now={now}
          />
        )}
        {shownDecided.length > 0 && !noMatch && (
          <>
            <h2 className="px-3 pt-6 pb-2 text-xs font-medium text-fg-subtle">
              {t("queue.decided")}{" "}
              <span className="tabular ms-0.5">{shownDecided.length}</span>
            </h2>
            <QueueList
              label={t("queue.decided")}
              data={data}
              entries={shownDecided}
              selectedId={selectedId}
              onSelect={onSelect}
              now={now}
              decided
            />
          </>
        )}
      </div>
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
            <AiTag />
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
