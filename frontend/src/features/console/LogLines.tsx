"use client";

import type { LogLine } from "@/data/types";
import { useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";

const levelStyles = {
  info: "text-fg-subtle",
  warn: "text-warning-fg",
  error: "text-danger-fg",
};

/** Log lines around the failure. Machine text, so left-to-right in both languages. */
export function LogLines({ lines }: { lines: LogLine[] }) {
  const t = useT("console");
  return (
    <ol
      dir="ltr"
      className="divide-y divide-line rounded-md border border-line font-mono text-xs"
    >
      {lines.map((line) => (
        <li
          key={`${line.offsetMs}-${line.service}`}
          data-level={line.level}
          className={cn(
            "grid grid-cols-[4.5rem_3.75rem_minmax(0,1fr)] gap-x-2 px-3 py-1.5",
            line.level === "error" && "bg-danger-soft",
          )}
        >
          <span className="tabular text-fg-subtle">+{line.offsetMs}ms</span>
          <span className={cn("font-semibold", levelStyles[line.level])}>
            {t(`evidence.logLevel.${line.level}`)}
          </span>
          <span className="min-w-0">
            <span className="text-fg-muted">{line.service} </span>
            <span
              className={cn(
                "break-words",
                line.level === "error" ? "text-danger-fg" : "text-fg",
              )}
            >
              {line.message}
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}
