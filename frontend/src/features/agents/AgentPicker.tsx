"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Chip } from "@/components/ui/Chip";
import { type AgentId, agentIds, agents } from "@/data/agents";
import { useL, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { AgentGlyph } from "./AgentGlyph";
import type { AgentModel } from "./agentModel";

/**
 * The list pane: L0 and L1 to choose from, then the L2 reviewer they both answer to. Each agent's
 * dot is green only when the backend calls a model; without a key it is grey and says so.
 */
export function AgentPicker({
  current,
  model,
}: {
  current: AgentId;
  /** Undefined while unknown: no dot. */
  model?: AgentModel;
}) {
  const t = useT("agents");
  const l = useL();
  const pathname = usePathname() ?? "";

  return (
    <div className="flex h-full flex-col gap-6 p-4">
      <header className="space-y-2 px-1 pt-1">
        <h1 className="text-lg font-semibold text-fg">{t("title")}</h1>
        <p className="text-sm text-fg-muted">{t("subtitle")}</p>
        <Chip tone="neutral">{t("demo")}</Chip>
      </header>

      <ol aria-label={t("picker.label")} className="relative space-y-1">
        {/* The relay line joining L0 → L1 → L2, behind the icons. */}
        <span
          aria-hidden="true"
          className="absolute start-[1.75rem] top-6 bottom-6 w-px bg-line-strong"
        />
        {agentIds.map((id) => {
          const selected = id === current;
          return (
            <li key={id} className="relative">
              <Link
                href={`${pathname}?agent=${id}`}
                replace
                scroll={false}
                aria-current={selected ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors",
                  selected ? "bg-selected shadow-e1" : "hover:bg-sunk",
                )}
              >
                <AgentGlyph agent={id} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-fg">
                    {l(agents[id].name)}
                  </span>
                  <span className="block truncate text-xs text-fg-muted">
                    {t(`picker.tagline.${id}`)}
                  </span>
                </span>
                {model !== undefined && (
                  <span
                    aria-hidden="true"
                    title={
                      model === null
                        ? t(`picker.noModel.${id}`)
                        : t("picker.online")
                    }
                    className={cn(
                      "size-1.5 shrink-0 rounded-full",
                      model === null ? "bg-fg-subtle" : "bg-success",
                    )}
                  />
                )}
              </Link>
            </li>
          );
        })}
        <li className="relative flex items-center gap-3 px-3 py-2.5">
          <AgentGlyph agent="l2" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-fg">
              {t("picker.l2")}
            </span>
            <span className="block truncate text-xs text-fg-muted">
              {t("picker.l2Role")}
            </span>
          </span>
          <Chip plain tone="neutral">
            {t("picker.human")}
          </Chip>
        </li>
      </ol>

      <p className="mt-auto px-1 text-xs text-fg-subtle">{t("picker.note")}</p>
    </div>
  );
}
