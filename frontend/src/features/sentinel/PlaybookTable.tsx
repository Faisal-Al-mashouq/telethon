"use client";

import { Chip } from "@/components/ui/Chip";
import { Switch } from "@/components/ui/Switch";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";
import type { Playbook, PlaybookId } from "./types";

/** PB-01..09 with a kill switch each. Off stops the playbook at once (DESIGN.md §6, policy 5). */
export function PlaybookTable({
  playbooks,
  busy,
  onToggle,
}: {
  playbooks: Playbook[];
  busy: Record<string, boolean>;
  onToggle: (id: PlaybookId, enabled: boolean) => void;
}) {
  const t = useT("sentinel");
  const l = useL();
  const { locale } = useLocale();
  const th = "px-4 py-2 font-medium whitespace-nowrap";

  return (
    <section
      aria-labelledby="sentinel-playbooks"
      className="rounded-lg border border-line bg-surface shadow-e1"
    >
      <div className="px-5 pt-4 pb-3">
        <h2 id="sentinel-playbooks" className="text-md font-semibold">
          {t("playbooks.title")}
        </h2>
        <p className="mt-1 text-sm text-fg-muted">{t("playbooks.intro")}</p>
      </div>
      <table
        aria-labelledby="sentinel-playbooks"
        className="w-full border-collapse text-sm"
      >
        <thead>
          <tr className="border-y border-line bg-sunk text-xs text-fg-muted">
            <th scope="col" className={cn(th, "text-start")}>
              {t("playbooks.col.playbook")}
            </th>
            <th scope="col" className={cn(th, "text-start")}>
              {t("playbooks.col.risk")}
            </th>
            <th scope="col" className={cn(th, "text-start")}>
              {t("playbooks.col.runsAt")}
            </th>
            <th scope="col" className={cn(th, "text-start")}>
              {t("playbooks.col.mode")}
            </th>
            <th scope="col" className={cn(th, "text-end")}>
              {t("playbooks.col.runs")}
            </th>
            <th scope="col" className={cn(th, "text-end")}>
              {t("playbooks.col.enabled")}
            </th>
          </tr>
        </thead>
        <tbody>
          {playbooks.map((pb) => (
            <tr
              key={pb.id}
              data-enabled={pb.enabled}
              className="border-b border-line last:border-b-0"
            >
              <th scope="row" className="px-4 py-2.5 text-start font-normal">
                <span className="flex items-baseline gap-2">
                  <span
                    dir="ltr"
                    className="shrink-0 font-mono text-xs text-fg-subtle"
                  >
                    {pb.id}
                  </span>
                  <span className="min-w-0">
                    <span className="block font-medium text-fg">
                      {l(pb.action)}
                    </span>
                    <span className="block text-xs text-fg-muted">
                      {t("playbooks.verify", { verify: l(pb.verify) })}
                    </span>
                    {!pb.enabled && (
                      <Chip tone="warning" dot className="mt-1">
                        {t("playbooks.stopped")}
                      </Chip>
                    )}
                  </span>
                </span>
              </th>
              <td className="px-4 py-2.5">
                <Chip tone={pb.risk === "medium" ? "warning" : "neutral"}>
                  {t(`playbooks.risk.${pb.risk}`)}
                </Chip>
              </td>
              <td className="px-4 py-2.5">
                <Chip tone={pb.runsAt === "soob" ? "accent" : "agg"} plain dot>
                  {t(`playbooks.runsAt.${pb.runsAt}`)}
                </Chip>
              </td>
              <td className="px-4 py-2.5 text-fg-muted">
                {t(pb.auto ? "playbooks.mode.auto" : "playbooks.mode.approval")}
              </td>
              <td className="tabular px-4 py-2.5 text-end text-fg-muted">
                {formatNumber(pb.runs, locale)}
              </td>
              <td className="px-4 py-2.5 text-end">
                <Switch
                  checked={pb.enabled}
                  disabled={busy[`playbook:${pb.id}`]}
                  label={t("playbooks.switchLabel", {
                    id: pb.id,
                    action: l(pb.action),
                  })}
                  onChange={(on) => onToggle(pb.id, on)}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
