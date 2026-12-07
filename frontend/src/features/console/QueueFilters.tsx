"use client";

import { Check, Search } from "lucide-react";
import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { assignees, people } from "@/data/fixtures";
import type { QueueFilter } from "@/data/selectors";
import { useL, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";

export interface QueueFiltersProps {
  value: QueueFilter;
  onChange: (value: QueueFilter) => void;
}

/** Search and a row of quiet filters above the review queue. */
export function QueueFilters({ value, onChange }: QueueFiltersProps) {
  const t = useT("console");
  const tc = useT("common");
  const l = useL();
  const set = (patch: Partial<QueueFilter>) => onChange({ ...value, ...patch });

  return (
    <div className="space-y-2 px-3 pb-3">
      <div className="relative flex h-8 items-center rounded-lg bg-sunk ring-1 ring-transparent transition-[box-shadow,background-color] duration-150 focus-within:bg-surface focus-within:ring-accent-line">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute start-2.5 size-3.5 text-fg-subtle"
          strokeWidth={1.75}
        />
        <input
          type="search"
          aria-label={t("queue.searchLabel")}
          placeholder={t("queue.searchPlaceholder")}
          value={value.query}
          onChange={(e) => set({ query: e.target.value })}
          onKeyDown={(e) => {
            if (e.key !== "Escape" || !value.query) return;
            e.stopPropagation();
            set({ query: "" });
          }}
          className="h-full w-full min-w-0 bg-transparent ps-8 pe-2.5 text-sm text-fg placeholder:text-fg-subtle focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden"
        />
      </div>
      <div className="flex flex-wrap items-center gap-1">
        <FilterMenu
          label={t("queue.assignee")}
          anyLabel={t("queue.any")}
          value={value.assignee}
          onChange={(assignee) => set({ assignee })}
          options={assignees.map((id) => ({
            value: id,
            label: l(people[id].name),
          }))}
        />
        <FilterMenu
          label={t("queue.owner")}
          anyLabel={t("queue.any")}
          value={value.owner}
          onChange={(owner) => set({ owner: owner as QueueFilter["owner"] })}
          options={(["soob", "aggregator", "customer", "unknown"] as const).map(
            (o) => ({ value: o, label: tc(`owner.${o}`) }),
          )}
        />
        <FilterMenu
          label={t("queue.channel")}
          anyLabel={t("queue.any")}
          value={value.channel}
          onChange={(channel) =>
            set({ channel: channel as QueueFilter["channel"] })
          }
          options={(["chat", "voice"] as const).map((c) => ({
            value: c,
            label: tc(`channel.${c}`),
          }))}
        />
        <button
          type="button"
          aria-pressed={value.pastSla}
          onClick={() => set({ pastSla: !value.pastSla })}
          className={cn(pill, value.pastSla ? pillOn : pillOff)}
        >
          {t("queue.pastSla")}
        </button>
      </div>
    </div>
  );
}

const pill =
  "inline-flex h-6 max-w-40 items-center rounded-full px-2.5 text-xs font-medium transition-colors duration-150";
const pillOff = "text-fg-muted ring-1 ring-line hover:bg-sunk hover:text-fg";
const pillOn = "bg-accent-soft text-accent-fg ring-1 ring-accent-line";

interface Option {
  value: string;
  label: string;
}

function FilterMenu({
  label,
  anyLabel,
  value,
  options,
  onChange,
}: {
  label: string;
  anyLabel: string;
  value: string;
  options: Option[];
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const items: Option[] = [{ value: "", label: anyLabel }, ...options];
  const chosen = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const current = Math.max(
      items.findIndex((o) => o.value === value),
      0,
    );
    menu.current
      ?.querySelectorAll<HTMLElement>("[role=menuitemradio]")
      [current]?.focus();
    const onDown = (e: PointerEvent) => {
      if (!wrapper.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
    // Focus the checked item once, when the menu opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function close() {
    setOpen(false);
    trigger.current?.focus();
  }

  function onMenuKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const all = Array.from(
      menu.current?.querySelectorAll<HTMLElement>("[role=menuitemradio]") ?? [],
    );
    const at = all.indexOf(document.activeElement as HTMLElement);
    let next = -1;
    if (e.key === "ArrowDown") next = (at + 1) % all.length;
    else if (e.key === "ArrowUp") next = (at - 1 + all.length) % all.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = all.length - 1;
    else if (e.key === "Escape") {
      e.stopPropagation();
      close();
    } else if (e.key === "Tab") setOpen(false);
    if (next < 0) return;
    e.preventDefault();
    all[next]?.focus();
  }

  return (
    <div ref={wrapper} className="relative min-w-0">
      <button
        ref={trigger}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={chosen ? `${label}: ${chosen.label}` : label}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          pill,
          chosen ? pillOn : pillOff,
          open && !chosen && "bg-sunk text-fg",
        )}
      >
        <span className="truncate">{chosen ? chosen.label : label}</span>
      </button>
      {open && (
        <div
          ref={menu}
          id={menuId}
          role="menu"
          aria-label={label}
          onKeyDown={onMenuKeyDown}
          className="absolute start-0 top-full z-30 mt-1 min-w-44 animate-enter rounded-xl bg-surface p-1 shadow-e2 ring-1 ring-line [--enter-rise:-2px]"
        >
          {items.map((o) => {
            const checked = o.value === value;
            return (
              <button
                key={o.value || "any"}
                type="button"
                role="menuitemradio"
                aria-checked={checked}
                tabIndex={-1}
                onClick={() => {
                  onChange(o.value);
                  close();
                }}
                className="flex h-8 w-full items-center gap-2 rounded-lg px-2 text-start text-sm text-fg transition-colors hover:bg-sunk focus-visible:bg-sunk focus-visible:outline-none"
              >
                <span className="min-w-0 flex-1 truncate">{o.label}</span>
                <Check
                  aria-hidden="true"
                  className={cn(
                    "size-3.5 shrink-0 text-accent-fg",
                    !checked && "invisible",
                  )}
                  strokeWidth={2}
                />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
