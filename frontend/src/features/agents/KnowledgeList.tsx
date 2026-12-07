"use client";

import {
  BookOpen,
  FileWarning,
  type LucideIcon,
  MessagesSquare,
  Network,
  Package,
  ScrollText,
  Shield,
  Sparkles,
} from "lucide-react";
import { Chip, type Tone } from "@/components/ui/Chip";
import type {
  AgentDefinition,
  KnowledgeKind,
  SourceStatus,
} from "@/data/agents";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { formatRelative } from "@/lib/format";

const kindIcons: Record<KnowledgeKind, LucideIcon> = {
  catalogue: Package,
  faq: MessagesSquare,
  policy: Shield,
  playbook: ScrollText,
  runbook: BookOpen,
  errorCodes: FileWarning,
  systemMap: Network,
  feedback: Sparkles,
};

const statusTones: Record<SourceStatus, Tone> = {
  synced: "success",
  syncing: "accent",
  stale: "warning",
};

/** The sources an agent reads before it answers, and how fresh each one is. */
export function KnowledgeList({
  agent,
  now,
}: {
  agent: AgentDefinition;
  now: number;
}) {
  const t = useT("agents");
  const l = useL();
  const { locale } = useLocale();
  return (
    <div className="space-y-4">
      <p className="text-sm text-fg-muted">{t("knowledge.caption")}</p>
      <div className="overflow-hidden rounded-xl ring-1 ring-line">
        <table className="w-full text-sm">
          <thead className="bg-sunk/60 text-start text-xs text-fg-subtle">
            <tr className="[&>th]:h-9 [&>th]:px-4 [&>th]:text-start [&>th]:font-medium">
              <th scope="col">{t("knowledge.source")}</th>
              <th scope="col">{t("knowledge.type")}</th>
              <th scope="col" className="w-28">
                {t("knowledge.size")}
              </th>
              <th scope="col" className="w-36">
                {t("knowledge.synced")}
              </th>
              <th scope="col" className="w-32">
                {t("knowledge.state")}
              </th>
            </tr>
          </thead>
          <tbody>
            {agent.knowledge.map((k) => {
              const Icon = kindIcons[k.kind];
              return (
                <tr
                  key={k.id}
                  className="border-t border-line [&>td]:h-12 [&>td]:px-4"
                >
                  <th scope="row" className="text-start font-medium text-fg">
                    <span className="flex items-center gap-2.5">
                      <span className="grid size-7 shrink-0 place-items-center rounded-md bg-sunk text-fg-muted">
                        <Icon
                          aria-hidden="true"
                          className="size-3.5"
                          strokeWidth={1.75}
                        />
                      </span>
                      <span className="truncate">{l(k.name)}</span>
                    </span>
                  </th>
                  <td className="text-fg-muted">
                    {t(`knowledge.kind.${k.kind}`)}
                  </td>
                  <td className="tabular text-fg-muted">
                    {t("knowledge.items", { count: k.items })}
                  </td>
                  <td className="tabular text-fg-muted">
                    {formatRelative(
                      now - k.syncedMinutesAgo * 60_000,
                      now,
                      locale,
                    )}
                  </td>
                  <td>
                    <Chip plain dot tone={statusTones[k.status]}>
                      {t(`knowledge.status.${k.status}`)}
                    </Chip>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {agent.id === "l1" && (
        <p className="flex items-center gap-2 text-sm text-fg-muted">
          <Sparkles
            aria-hidden="true"
            className="size-3.5 text-accent-fg"
            strokeWidth={1.75}
          />
          {t("knowledge.learns")}
        </p>
      )}
    </div>
  );
}
