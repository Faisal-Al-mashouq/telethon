"use client";

import { Layers } from "lucide-react";
import { useEffect, useRef, type KeyboardEvent } from "react";
import { AiTag } from "@/components/domain/AiTag";
import { confidenceLevel } from "@/components/domain/ConfidenceMeter";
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

const NEXT = new Set(["ArrowDown", "j", "J"]);
const PREV = new Set(["ArrowUp", "k", "K"]);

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
      <div className="flex items-baseline justify-between gap-2 px-4 pt-4 pb-2">
        <h2 className="text-md font-semibold">
          {t("queue.heading")}{" "}
          <span className="tabular text-fg-subtle">{entries.length}</span>
        </h2>
        <span className="text-xs text-fg-subtle">{t("queue.sortedBy")}</span>
      </div>
      <div className="relative min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        {entries.length === 0 ? (
          <div className="mx-2 rounded-md border border-dashed border-line-strong px-4 py-6 text-center">
            <p className="text-base font-semibold">{t("queue.emptyTitle")}</p>
            <p className="mt-1 text-sm text-fg-muted">{t("queue.emptyBody")}</p>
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
            <h2 className="px-2 pt-5 pb-2 text-sm font-semibold text-fg-muted">
              {t("queue.decided")}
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
    <div className="flex items-center gap-2 border-t border-line px-4 py-2 text-xs text-fg-subtle">
      <span className="min-w-0 flex-1 truncate">{t("queue.keys")}</span>
      <span aria-hidden="true" className="text-fg-muted">
        {t("actions.shortcuts")}
      </span>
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
        "group/list space-y-1 rounded-md",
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
  const low =
    !investigating &&
    verdict.owner !== "unknown" &&
    confidenceLevel(verdict.confidence) === "low";
  const decidedAt = lead.actions.at(-1)?.at;

  return (
    <div
      id={`q-${entry.leadCaseId}`}
      role="option"
      aria-selected={selected}
      data-case={entry.leadCaseId}
      onClick={() => onSelect(entry.leadCaseId)}
      className={cn(
        "relative cursor-pointer rounded-md border px-3 py-2.5 transition-colors duration-150",
        selected
          ? "border-accent-line bg-accent-soft group-focus-visible/list:outline-2 group-focus-visible/list:outline-offset-1 group-focus-visible/list:outline-accent"
          : "border-transparent hover:bg-sunk",
      )}
    >
      {selected && (
        <span
          aria-hidden="true"
          className="absolute inset-y-2 start-0 w-0.5 rounded-full bg-accent"
        />
      )}
      <div className="flex items-start justify-between gap-2">
        <p
          className={cn(
            "min-w-0 text-base leading-snug font-medium",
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
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        {entry.kind === "incident" ? (
          <Chip tone="ink" className="gap-1">
            <Layers
              aria-hidden="true"
              className="me-1 inline size-3 align-[-2px]"
            />
            {t("queue.incident")} ·{" "}
            {tc("customers", { count: entry.customerCount })}
          </Chip>
        ) : (
          <span className="font-mono text-[11px] text-fg-subtle" dir="ltr">
            {entry.leadCaseId}
          </span>
        )}
        {investigating ? (
          <Chip tone="accent" className="gap-1">
            <span
              aria-hidden="true"
              className="size-1.5 animate-pulse rounded-full bg-accent motion-reduce:animate-none"
            />
            {t("queue.investigating")}
          </Chip>
        ) : decided ? (
          <Chip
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
              owner={verdict.owner}
              aggregatorId={verdict.aggregatorId}
            />
            <AiTag confidence={verdict.confidence} />
          </>
        )}
        {low && !decided && (
          <Chip tone="warning">{t("queue.lowConfidence")}</Chip>
        )}
      </div>
    </div>
  );
}
