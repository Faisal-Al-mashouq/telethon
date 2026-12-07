"use client";

import {
  type LucideIcon,
  Monitor,
  Moon,
  Palette,
  RotateCcw,
  Sun,
} from "lucide-react";
import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { useT } from "@/i18n/I18nProvider";
import {
  type Appearance,
  type SchemeId,
  schemes,
  type Theme,
} from "@/lib/appearance";
import { cn } from "@/lib/cn";
import { useAppearance } from "@/store/appearance";

const themeIcons: Record<Theme, LucideIcon> = {
  system: Monitor,
  light: Sun,
  dark: Moon,
};

// The radio is hidden; its label shows the focus ring instead.
const focusRing =
  "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent";

/** The rail's appearance button and its panel: theme, colours per mode, panes and density. */
export function AppearanceMenu({ className }: { className?: string }) {
  const t = useT("common");
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const titleId = useId();
  const a = useAppearance();
  const { load, update, reset } = a;

  useEffect(load, [load]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrapper.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || !open) return;
    // Keep the console's own Escape (cancel an edit) from firing too.
    e.stopPropagation();
    setOpen(false);
    trigger.current?.focus();
  };

  return (
    <div
      ref={wrapper}
      className={cn("relative", className)}
      onKeyDown={onKeyDown}
    >
      <button
        ref={trigger}
        type="button"
        aria-label={t("appearance.title")}
        title={t("appearance.title")}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((o) => !o)}
        className="grid size-9 place-items-center rounded-lg text-fg-muted transition-colors hover:bg-sunk hover:text-fg aria-expanded:bg-selected aria-expanded:text-fg aria-expanded:shadow-e1"
      >
        <Palette
          aria-hidden="true"
          className="size-[18px]"
          strokeWidth={1.75}
        />
      </button>

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-labelledby={titleId}
          className="absolute start-full bottom-0 z-40 ms-3 max-h-[calc(100dvh-var(--presenter-h)-2rem)] w-[22rem] space-y-6 overflow-y-auto rounded-2xl bg-surface p-5 shadow-e2 ring-1 ring-line"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 id={titleId} className="text-md font-semibold">
              {t("appearance.title")}
            </h2>
            <button
              type="button"
              onClick={reset}
              className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-sm text-fg-muted transition-colors hover:bg-sunk hover:text-fg"
            >
              <RotateCcw
                aria-hidden="true"
                className="size-3.5"
                strokeWidth={1.75}
              />
              {t("appearance.reset")}
            </button>
          </div>

          <Segmented
            legend={t("appearance.theme")}
            name="theme"
            value={a.theme}
            onChange={(theme) => update({ theme })}
            options={(["system", "light", "dark"] as const).map((v) => ({
              value: v,
              label: t(`appearance.${v}`),
              icon: themeIcons[v],
            }))}
          />

          <SchemePicker
            legend={t("appearance.lightColours")}
            mode="light"
            value={a.light}
            onChange={(light) => update({ light })}
          />
          <SchemePicker
            legend={t("appearance.darkColours")}
            mode="dark"
            value={a.dark}
            onChange={(dark) => update({ dark })}
          />

          <Segmented
            legend={t("appearance.surfaces")}
            name="glass"
            value={a.glass}
            onChange={(glass) => update({ glass })}
            options={(["glass", "solid"] as const).map((v) => ({
              value: v,
              label: t(`appearance.${v}`),
            }))}
          />
          <Segmented
            legend={t("appearance.density")}
            name="density"
            value={a.density}
            onChange={(density) => update({ density })}
            options={(["comfortable", "compact"] as const).map((v) => ({
              value: v,
              label: t(`appearance.${v}`),
            }))}
          />

          <p className="text-xs text-fg-subtle">{t("appearance.saved")}</p>
        </div>
      )}
    </div>
  );
}

function Segmented<V extends string>({
  legend,
  name,
  value,
  options,
  onChange,
}: {
  legend: string;
  name: keyof Appearance;
  value: V;
  options: { value: V; label: string; icon?: LucideIcon }[];
  onChange: (value: V) => void;
}) {
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="mb-2 text-xs font-medium text-fg-subtle">
        {legend}
      </legend>
      <div className="grid auto-cols-fr grid-flow-col gap-1 rounded-lg bg-sunk p-1">
        {options.map(({ value: v, label, icon: Icon }) => (
          <label
            key={v}
            className={cn(
              "flex h-8 min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-sm px-2 text-sm font-medium text-fg-muted transition-colors hover:text-fg has-checked:bg-surface has-checked:text-fg has-checked:shadow-e1",
              focusRing,
            )}
          >
            <input
              type="radio"
              name={name}
              value={v}
              checked={value === v}
              onChange={() => onChange(v)}
              className="sr-only"
            />
            {Icon && (
              <Icon
                aria-hidden="true"
                className="size-3.5 shrink-0"
                strokeWidth={1.75}
              />
            )}
            <span className="truncate">{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function SchemePicker({
  legend,
  mode,
  value,
  onChange,
}: {
  legend: string;
  mode: "light" | "dark";
  value: SchemeId;
  onChange: (id: SchemeId) => void;
}) {
  const t = useT("common");
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-xs font-medium text-fg-subtle">
        {legend}
      </legend>
      <div className="grid grid-cols-5 gap-x-2 gap-y-3">
        {schemes.map(({ id, [mode]: c }) => (
          <label
            key={id}
            className="group/sw flex min-w-0 cursor-pointer flex-col items-center gap-1.5"
          >
            <input
              type="radio"
              name={`scheme-${mode}`}
              value={id}
              checked={value === id}
              onChange={() => onChange(id)}
              className="peer sr-only"
            />
            <span
              aria-hidden="true"
              style={{ background: c.base }}
              className="relative block h-10 w-full overflow-hidden rounded-lg shadow-[inset_0_0_0_1px_var(--color-line)] ring-accent ring-offset-2 ring-offset-surface transition-shadow group-hover/sw:shadow-[inset_0_0_0_1px_var(--color-line-strong)] peer-checked:ring-2 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-accent"
            >
              <span
                style={{ background: c.surface }}
                className="absolute start-2 -end-1 top-2 -bottom-1 rounded-ss-md shadow-[0_0_0_1px_rgb(0_0_0/0.06)]"
              />
              <span
                style={{ background: c.accent }}
                className="absolute start-3.5 top-3.5 h-1.5 w-4 rounded-full"
              />
            </span>
            <span className="max-w-full truncate text-[11px] leading-none text-fg-muted peer-checked:font-medium peer-checked:text-fg">
              {t(`appearance.scheme.${id}`)}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
