"use client";

import { Check, Lock, RotateCcw } from "lucide-react";
import { type CSSProperties, type ReactNode, useId } from "react";
import { Button } from "@/components/ui/Button";
import { Switch } from "@/components/ui/Switch";
import {
  type AgentDefinition,
  languages,
  limits,
  ownerOptions,
} from "@/data/agents";
import { useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { formatPercent } from "@/lib/format";
import { useAgentConfig } from "@/store/agentConfig";
import { ChangeHistory } from "./ChangeHistory";

/** The limits an agent works within, who changed them, and a way back to the defaults. */
export function AgentSettings({ agent }: { agent: AgentDefinition }) {
  const t = useT("agents");
  const reset = useAgentConfig((s) => s.reset);
  const allChanges = useAgentConfig((s) => s.changes);
  const changes = allChanges.filter((c) => c.agent === agent.id);

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-fg-muted">{t("settings.caption")}</p>
        <Button variant="ghost" size="sm" onClick={() => reset(agent.id)}>
          <RotateCcw aria-hidden="true" strokeWidth={1.75} />
          {t("settings.reset")}
        </Button>
      </div>
      <div className="divide-y divide-line overflow-hidden rounded-xl ring-1 ring-line">
        {agent.id === "l0" ? <L0Rows /> : <L1Rows />}
      </div>
      <ChangeHistory changes={changes} />
      <p className="text-xs text-fg-subtle">{t("settings.saved")}</p>
    </div>
  );
}

function L0Rows() {
  const t = useT("agents");
  const { locale } = useLocale();
  const s = useAgentConfig((st) => st.settings.l0);
  const update = useAgentConfig((st) => st.update);
  return (
    <>
      <Row name="languages">
        <Checks
          legendKey="languages"
          options={languages.map((l) => ({
            value: l,
            label: t(`settings.languageName.${l}`),
            checked: s.languages.includes(l),
            // L0 always speaks at least one language.
            disabled: s.languages.length === 1 && s.languages.includes(l),
          }))}
          onToggle={(l, on) =>
            update(
              "l0",
              "languages",
              languages.filter((x) => (x === l ? on : s.languages.includes(x))),
            )
          }
        />
      </Row>
      <Row name="handoffConfidence">
        <Slider
          name="handoffConfidence"
          value={s.handoffConfidence}
          text={formatPercent(s.handoffConfidence, locale)}
          onChange={(v) => update("l0", "handoffConfidence", v)}
        />
      </Row>
      <Row name="maxTurns">
        <Slider
          name="maxTurns"
          value={s.maxTurns}
          text={t("settings.value.turns", { count: s.maxTurns })}
          onChange={(v) => update("l0", "maxTurns", v)}
        />
      </Row>
      <Row name="voice" control>
        {(labelId) => (
          <Switch
            checked={s.voice}
            onChange={(on) => update("l0", "voice", on)}
            aria-labelledby={labelId}
          />
        )}
      </Row>
      <Row name="hideOrderIds">
        <Locked />
      </Row>
    </>
  );
}

function L1Rows() {
  const t = useT("agents");
  const { locale } = useLocale();
  const s = useAgentConfig((st) => st.settings.l1);
  const update = useAgentConfig((st) => st.update);
  return (
    <>
      <Row name="ownerConfidence">
        <Slider
          name="ownerConfidence"
          value={s.ownerConfidence}
          text={formatPercent(s.ownerConfidence, locale)}
          onChange={(v) => update("l1", "ownerConfidence", v)}
        />
      </Row>
      <Row name="owners">
        <Checks
          legendKey="owners"
          options={ownerOptions.map((o) => ({
            value: o,
            label: t(`settings.owner.${o}`),
            checked: s.owners.includes(o),
            disabled: o === "unknown",
          }))}
          onToggle={(o, on) =>
            update(
              "l1",
              "owners",
              ownerOptions.filter((x) => (x === o ? on : s.owners.includes(x))),
            )
          }
        />
      </Row>
      <Row name="groupAfter">
        <Slider
          name="groupAfter"
          value={s.groupAfter}
          text={t("settings.value.cases", { count: s.groupAfter })}
          onChange={(v) => update("l1", "groupAfter", v)}
        />
      </Row>
      <Row name="timeBudget">
        <Slider
          name="timeBudget"
          value={s.timeBudget}
          text={t("settings.value.seconds", { count: s.timeBudget })}
          onChange={(v) => update("l1", "timeBudget", v)}
        />
      </Row>
      <Row name="humanApproval">
        <Locked />
      </Row>
    </>
  );
}

type RowName =
  | "languages"
  | "handoffConfidence"
  | "maxTurns"
  | "voice"
  | "hideOrderIds"
  | "ownerConfidence"
  | "owners"
  | "groupAfter"
  | "timeBudget"
  | "humanApproval";

/** One setting: its name and what it does on the start side, the control on the end side. */
function Row({
  name,
  control,
  children,
}: {
  name: RowName;
  /** The control takes the label's id (for a switch). */
  control?: boolean;
  children: ReactNode | ((labelId: string) => ReactNode);
}) {
  const t = useT("agents");
  const labelId = useId();
  return (
    <div className="flex items-center gap-8 px-4 py-4">
      <div className="min-w-0 flex-1 space-y-0.5">
        <p id={labelId} className="text-sm font-medium text-fg">
          {t(`settings.${name}.label`)}
        </p>
        <p className="text-sm text-fg-muted">{t(`settings.${name}.hint`)}</p>
      </div>
      <div className="flex w-[25rem] shrink-0 justify-end">
        {control && typeof children === "function"
          ? children(labelId)
          : (children as ReactNode)}
      </div>
    </div>
  );
}

function Slider({
  name,
  value,
  text,
  onChange,
}: {
  name: keyof typeof limits;
  value: number;
  text: string;
  onChange: (value: number) => void;
}) {
  const t = useT("agents");
  const { min, max, step } = limits[name];
  const fill = ((value - min) / (max - min)) * 100;
  return (
    <div className="flex w-full items-center gap-3">
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={t(`settings.${name}.label`)}
        aria-valuetext={text}
        // Steps like 0.05 drift in floating point; keep two decimals.
        onChange={(e) =>
          onChange(Math.round(Number(e.target.value) * 100) / 100)
        }
        style={{ "--fill": `${fill}%` } as CSSProperties}
        className="h-1.5 min-w-0 flex-1 cursor-pointer appearance-none rounded-full bg-[linear-gradient(to_right,var(--color-accent)_var(--fill),var(--color-sunk)_var(--fill))] ring-1 ring-line focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent rtl:bg-[linear-gradient(to_left,var(--color-accent)_var(--fill),var(--color-sunk)_var(--fill))] [&::-moz-range-thumb]:size-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-white [&::-moz-range-thumb]:shadow-e2 [&::-webkit-slider-thumb]:size-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow-[0_0_0_1px_var(--color-line-strong),var(--shadow-e1)]"
      />
      <output className="tabular w-20 shrink-0 text-end text-sm font-medium text-fg">
        {text}
      </output>
    </div>
  );
}

function Checks<V extends string>({
  legendKey,
  options,
  onToggle,
}: {
  legendKey: "languages" | "owners";
  options: { value: V; label: string; checked: boolean; disabled?: boolean }[];
  onToggle: (value: V, on: boolean) => void;
}) {
  const t = useT("agents");
  return (
    <fieldset className="flex flex-wrap justify-end gap-1.5">
      <legend className="sr-only">{t(`settings.${legendKey}.label`)}</legend>
      {options.map((o) => (
        <label
          key={o.value}
          className={cn(
            "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium ring-1 transition-colors select-none",
            "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent",
            o.checked
              ? "bg-accent-soft text-accent-fg ring-transparent"
              : "text-fg-muted ring-line hover:text-fg",
            o.disabled ? "cursor-not-allowed" : "cursor-pointer",
          )}
        >
          <input
            type="checkbox"
            checked={o.checked}
            disabled={o.disabled}
            onChange={(e) => onToggle(o.value, e.target.checked)}
            className="sr-only"
          />
          {o.checked && (
            <Check aria-hidden="true" className="size-3.5" strokeWidth={2} />
          )}
          {o.label}
        </label>
      ))}
    </fieldset>
  );
}

function Locked() {
  const t = useT("agents");
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-medium text-fg-subtle">
      <Lock aria-hidden="true" className="size-3.5" strokeWidth={1.75} />
      {t("settings.locked")}
    </span>
  );
}
