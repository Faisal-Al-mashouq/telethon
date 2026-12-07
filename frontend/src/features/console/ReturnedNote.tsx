"use client";

import { Undo2 } from "lucide-react";
import { people } from "@/data/fixtures";
import type { Case } from "@/data/types";
import { useL, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";

/** The owner sent this case back: who, and the reason they gave. Gone once it is decided again. */
export function ReturnedNote({
  kase,
  className,
}: {
  kase: Case;
  className?: string;
}) {
  const t = useT("console");
  const l = useL();
  const last = kase.actions.at(-1);
  if (kase.stage !== "review" || last?.kind !== "returned") return null;
  const who = people[last.by];
  return (
    <div
      role="note"
      className={cn(
        "flex gap-3 rounded-xl border border-warning-line bg-warning-soft px-5 py-4 text-sm",
        className,
      )}
    >
      <Undo2
        aria-hidden="true"
        className="mt-0.5 size-4 shrink-0 text-warning-fg rtl:-scale-x-100"
      />
      <div className="space-y-1">
        <p className="font-semibold text-warning-fg">
          {t("returnedNote.title", { name: who ? l(who.name) : last.by })}
        </p>
        <p className="wrap-anywhere text-fg">{last.note}</p>
        <p className="text-fg-muted">{t("returnedNote.next")}</p>
      </div>
    </div>
  );
}
