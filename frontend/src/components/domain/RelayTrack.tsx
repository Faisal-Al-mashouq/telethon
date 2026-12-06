"use client";

import type { CaseStage } from "@/data/types";
import { useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";

const hops = ["l0", "l1", "l2", "owner"] as const;
type Hop = (typeof hops)[number];

function currentHop(stage: CaseStage): number {
  switch (stage) {
    case "investigating":
      return 1;
    case "review":
    case "rejected":
      return 2;
    case "with_owner":
      return 3;
    case "fixed":
      return 4;
  }
}

/** CaseRelay's signature: where a case is on its way from the customer to whoever fixes it. */
export function RelayTrack({
  stage,
  className,
}: {
  stage: CaseStage;
  className?: string;
}) {
  const t = useT("common");
  const current = currentHop(stage);
  return (
    <ol
      aria-label={t("relay.label")}
      className={cn("flex items-center", className)}
    >
      {hops.map((hop: Hop, i) => {
        const state = i < current ? "done" : i === current ? "current" : "todo";
        return (
          <li
            key={hop}
            data-state={state}
            aria-current={state === "current" ? "step" : undefined}
            className="flex items-center"
          >
            {i > 0 && (
              <span
                aria-hidden="true"
                className={cn(
                  "h-px w-4 transition-colors duration-300",
                  i <= current ? "bg-accent" : "bg-line-strong",
                )}
              />
            )}
            <span
              className={cn(
                "flex h-5 items-center rounded-sm px-1.5 text-xs font-semibold transition-colors duration-300",
                state === "done" && "bg-accent-soft text-accent-fg",
                state === "current" && "bg-accent text-white",
                state === "todo" &&
                  "text-fg-subtle ring-1 ring-line-strong ring-inset",
              )}
            >
              {t(`relay.${hop}`)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
