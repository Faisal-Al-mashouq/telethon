"use client";

import { HumanStamp } from "@/components/domain/HumanStamp";
import type { AgentLanguage, OwnerOption } from "@/data/agents";
import { useLocale, useT } from "@/i18n/I18nProvider";
import { formatPercent } from "@/lib/format";
import type {
  ChangeValue,
  ConfigChange,
  SettingKey,
} from "@/store/agentConfig";

/** Who changed an agent's settings, what they changed and when. Newest first. */
export function ChangeHistory({ changes }: { changes: ConfigChange[] }) {
  const t = useT("agents");
  const describe = useDescribe();
  return (
    <section aria-labelledby="agent-history" className="space-y-3">
      <h3 id="agent-history" className="text-sm font-semibold text-fg">
        {t("history.heading")}
      </h3>
      {changes.length === 0 ? (
        <p className="text-sm text-fg-subtle">{t("history.empty")}</p>
      ) : (
        <ol className="space-y-2.5">
          {changes.map((c) => (
            <li
              key={c.id}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1"
            >
              <span className="min-w-0 text-sm text-fg">{describe(c)}</span>
              <HumanStamp by={c.by} at={c.at} className="text-xs" />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function useDescribe() {
  const t = useT("agents");
  const { locale } = useLocale();
  const list = (items: string[]) =>
    new Intl.ListFormat(locale, { style: "short", type: "unit" }).format(items);

  const value = (key: SettingKey, v: ChangeValue): string => {
    switch (key) {
      case "handoffConfidence":
      case "ownerConfidence":
        return formatPercent(Number(v), locale);
      case "maxTurns":
        return t("settings.value.turns", { count: Number(v) });
      case "groupAfter":
        return t("settings.value.cases", { count: Number(v) });
      case "timeBudget":
        return t("settings.value.seconds", { count: Number(v) });
      case "voice":
        return t(v ? "history.on" : "history.off");
      case "languages":
        return list(
          (v as AgentLanguage[]).map((l) => t(`settings.languageName.${l}`)),
        );
      case "owners":
        return list((v as OwnerOption[]).map((o) => t(`settings.owner.${o}`)));
    }
  };

  return (c: ConfigChange): string => {
    if (c.key === "reset") return t("history.reset");
    if (c.key === "tool")
      return t(c.value ? "history.toolOn" : "history.toolOff", {
        tool: c.tool ?? "",
      });
    return t("history.set", {
      setting: t(`settings.${c.key}.label`),
      value: c.value === undefined ? "" : value(c.key, c.value),
    });
  };
}
