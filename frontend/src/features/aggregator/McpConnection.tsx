"use client";

import { Bot, Eye, EyeOff } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { formatRelative } from "@/lib/format";
import { CopyButton } from "./CopyButton";
import { maskKey } from "./select";

export interface McpConnectionProps {
  endpoint: string;
  apiKey: string;
  connected: boolean;
  agentName: string;
  /** When the agent last called CaseRelay. */
  lastSeen?: number;
  now: number;
  auto: boolean;
  onAutoChange: (on: boolean) => void;
}

/** How the partner's agent reaches CaseRelay, and whether it is working cases. */
export function McpConnection({
  endpoint,
  apiKey,
  connected,
  agentName,
  lastSeen,
  now,
  auto,
  onAutoChange,
}: McpConnectionProps) {
  const t = useT("aggregator");
  const { locale } = useLocale();
  const [revealed, setRevealed] = useState(false);
  const switchId = useId();

  return (
    <section
      aria-labelledby="mcp-connection-heading"
      className="rounded-lg border border-line bg-surface shadow-e1"
    >
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
        <h2 id="mcp-connection-heading" className="text-md font-semibold">
          {t("mcp.connection")}
        </h2>
        <Chip tone={connected ? "success" : "neutral"} dot>
          {connected ? t("mcp.connected") : t("mcp.disconnected")}
        </Chip>
      </div>
      <dl className="divide-y divide-line">
        <Field label={t("mcp.endpoint")}>
          <code
            dir="ltr"
            className="min-w-0 flex-1 truncate rounded-sm bg-sunk px-2 py-1 font-mono text-sm text-fg"
            title={endpoint}
          >
            {endpoint}
          </code>
          <CopyButton value={endpoint} label={t("mcp.copyEndpoint")} />
        </Field>
        <Field label={t("mcp.apiKey")}>
          <code
            dir="ltr"
            className="min-w-0 flex-1 truncate rounded-sm bg-sunk px-2 py-1 font-mono text-sm text-fg"
          >
            {revealed ? apiKey : maskKey(apiKey)}
          </code>
          <Button
            variant="ghost"
            size="icon"
            aria-pressed={revealed}
            aria-label={revealed ? t("mcp.hide") : t("mcp.show")}
            title={revealed ? t("mcp.hide") : t("mcp.show")}
            onClick={() => setRevealed((r) => !r)}
          >
            {revealed ? (
              <EyeOff aria-hidden="true" />
            ) : (
              <Eye aria-hidden="true" />
            )}
          </Button>
          <CopyButton value={apiKey} label={t("mcp.copyKey")} />
        </Field>
        <Field label={t("mcp.agent")}>
          <span className="inline-flex min-w-0 items-center gap-2 text-base font-medium">
            <span
              aria-hidden="true"
              className="grid size-6 place-items-center rounded-full border border-agg-line bg-agg-soft text-agg-fg"
            >
              <Bot className="size-3.5" />
            </span>
            {agentName}
          </span>
          <span className="ms-auto text-sm text-fg-muted">
            {t("mcp.lastSeen")}:{" "}
            <span className="text-fg">
              {lastSeen === undefined
                ? t("mcp.neverSeen")
                : formatRelative(lastSeen, now, locale)}
            </span>
          </span>
        </Field>
      </dl>
      <div className="flex items-start gap-3 border-t border-line px-5 py-4">
        <div className="min-w-0 flex-1 space-y-0.5">
          <p id={`${switchId}-label`} className="text-base font-medium">
            {t("mcp.auto")}
          </p>
          <p id={`${switchId}-hint`} className="text-sm text-fg-muted">
            {t("mcp.autoHint")}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={auto}
          aria-labelledby={`${switchId}-label`}
          aria-describedby={`${switchId}-hint`}
          onClick={() => onAutoChange(!auto)}
          className={cn(
            "relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors duration-150 outline-none focus-visible:shadow-ring-accent motion-reduce:transition-none",
            auto ? "border-agg bg-agg" : "border-line-strong bg-sunk",
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              "size-3.5 rounded-full bg-white shadow-e1 transition-transform duration-150 motion-reduce:transition-none",
              auto
                ? "translate-x-[1.125rem] rtl:-translate-x-[1.125rem]"
                : "translate-x-0.5 rtl:-translate-x-0.5",
            )}
          />
        </button>
      </div>
    </section>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7rem_minmax(0,1fr)] items-center gap-3 px-5 py-2.5">
      <dt className="text-sm text-fg-muted">{label}</dt>
      <dd className="flex min-w-0 items-center gap-1">{children}</dd>
    </div>
  );
}
