"use client";

import { CircleAlert, Inbox, SearchX } from "lucide-react";
import type { ReactNode } from "react";
import { useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { Button } from "./Button";

export interface StatePanelProps {
  kind: "empty" | "error" | "not-found";
  title?: string;
  body?: ReactNode;
  action?: ReactNode;
  onRetry?: () => void;
  className?: string;
}

/** The empty, error and not-found states every screen shares. */
export function StatePanel({
  kind,
  title,
  body,
  action,
  onRetry,
  className,
}: StatePanelProps) {
  const t = useT("common");
  const Icon =
    kind === "error" ? CircleAlert : kind === "not-found" ? SearchX : Inbox;
  const heading =
    title ??
    (kind === "error"
      ? t("states.errorTitle")
      : kind === "not-found"
        ? t("states.notFound")
        : t("states.emptyTitle"));
  const text = body ?? (kind === "error" ? t("states.errorBody") : undefined);

  return (
    <div
      role={kind === "error" ? "alert" : "status"}
      className={cn(
        "flex flex-col items-center justify-center gap-3 px-6 py-12 text-center",
        className,
      )}
    >
      <span
        className={cn(
          "grid size-10 place-items-center rounded-lg border",
          kind === "error"
            ? "border-danger-line bg-danger-soft text-danger-fg"
            : "border-line bg-sunk text-fg-subtle",
        )}
      >
        <Icon aria-hidden="true" className="size-5" />
      </span>
      <div className="max-w-sm space-y-1">
        <p className="text-md font-semibold text-fg">{heading}</p>
        {text && <p className="text-base text-fg-muted">{text}</p>}
      </div>
      {onRetry && <Button onClick={onRetry}>{t("states.retry")}</Button>}
      {action}
    </div>
  );
}
