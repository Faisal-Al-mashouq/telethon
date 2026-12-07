"use client";

import { Eye } from "lucide-react";
import { people } from "@/data/fixtures";
import { useL, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";

export interface MaskedTextProps {
  masked: string;
  value: string;
  /** Set once someone revealed it; the reveal is logged on the case. */
  revealedBy?: string;
  onReveal?: () => void;
  /** What the reveal button says; defaults to the generic "Reveal customer details". */
  revealLabel?: string;
  ltr?: boolean;
  className?: string;
}

/** Personal data is masked in staff views. Revealing it is one click, and it is logged. */
export function MaskedText({
  masked,
  value,
  revealedBy,
  onReveal,
  revealLabel,
  ltr,
  className,
}: MaskedTextProps) {
  const t = useT("common");
  const l = useL();
  if (revealedBy) {
    const who = people[revealedBy] ? l(people[revealedBy].name) : revealedBy;
    return (
      <span
        className={cn("inline-flex min-w-0 items-baseline gap-2", className)}
      >
        <span dir={ltr ? "ltr" : undefined} className="truncate">
          {value}
        </span>
        <span className="sr-only">{t("mask.revealedBy", { name: who })}</span>
      </span>
    );
  }
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5", className)}>
      <span dir={ltr ? "ltr" : undefined} className="truncate tracking-wide">
        {masked}
      </span>
      {onReveal && (
        <button
          type="button"
          onClick={onReveal}
          aria-label={revealLabel ?? t("mask.revealLabel")}
          title={revealLabel ?? t("mask.revealLabel")}
          className="relative grid size-6 shrink-0 place-items-center rounded-sm text-fg-subtle transition-colors after:absolute after:-inset-1.5 after:content-[''] hover:bg-sunk hover:text-fg"
        >
          <Eye aria-hidden="true" className="size-3.5" />
        </button>
      )}
    </span>
  );
}
