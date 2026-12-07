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
                  "h-px w-3",
                  i <= current ? "bg-accent-line" : "bg-line",
                )}
              />
            )}
            <span
              data-highlight={
                state === "current"
                  ? hop === "owner"
                    ? "pill"
                    : "circle"
                  : undefined
              }
              className={cn(
                "flex h-6 items-center justify-center rounded-full px-2 text-xs font-medium",
                state === "done" && "text-accent-fg",
                state === "todo" && "text-fg-subtle",
                // The hop the case has reached: ringed, so "where are we" reads at a glance.
                state === "current" &&
                  "mx-0.5 h-7 bg-accent-soft font-semibold text-accent-fg shadow-[0_0_0_3px_var(--color-accent-soft)] ring-[1.5px] ring-accent",
                state === "current" && hop !== "owner" && "aspect-square px-0",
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
