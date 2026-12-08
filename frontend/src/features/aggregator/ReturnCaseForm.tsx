"use client";

import { ChevronRight, Undo2 } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";
import { HumanStamp } from "@/components/domain/HumanStamp";
import { Button } from "@/components/ui/Button";
import { MAX_TEXT } from "@/data/commands";
import type { AggregatorCase } from "@/data/types";
import { useT } from "@/i18n/I18nProvider";
import { useDemo } from "@/store/demo";
import { PORTAL_USER } from "./PostFixForm";

const field =
  "w-full rounded-md border border-line-input bg-surface px-2.5 py-1.5 text-base text-fg shadow-e1 outline-none placeholder:text-fg-subtle focus-visible:border-accent focus-visible:shadow-ring-accent aria-invalid:border-danger";

/**
 * The aggregator's way to say the fault isn't theirs. It needs a reason, and it sends the case
 * back to Soob's reviewer instead of leaving it to run out its timer. Folded away by default.
 */
export function ReturnCaseForm({ ac }: { ac: AggregatorCase }) {
  const t = useT("aggregator");
  const returnCase = useDemo((s) => s.returnCase);
  const [reason, setReason] = useState("");
  const [error, setError] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const id = useId();

  if (ac.status === "fixed") return null;
  if (ac.status === "returned") {
    const returned = ac.thread.findLast((m) => m.kind === "returned");
    return (
      <div
        role="status"
        className="space-y-2 rounded-lg border border-warning-line bg-warning-soft p-4"
      >
        <p className="text-sm text-fg">
          <span className="font-semibold text-warning-fg">
            {t("return.doneTitle")}.
          </span>{" "}
          {t("return.doneBody")}
        </p>
        {returned && <HumanStamp by={returned.author} at={returned.at} />}
      </div>
    );
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const text = reason.trim();
    if (!text) {
      setError(true);
      textareaRef.current?.focus();
      return;
    }
    returnCase(ac.id, PORTAL_USER, text);
  };

  return (
    <details className="group/fold rounded-lg border border-line bg-surface shadow-e1">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg px-4 py-3 text-sm font-medium text-fg-muted transition-colors hover:text-fg [&::-webkit-details-marker]:hidden">
        <ChevronRight
          aria-hidden="true"
          className="size-4 shrink-0 text-fg-subtle transition-transform group-open/fold:rotate-90 rtl:-scale-x-100 rtl:group-open/fold:-rotate-90"
        />
        {t("return.summary")}
      </summary>
      <form noValidate onSubmit={submit} className="space-y-3 px-4 pb-4">
        <div className="space-y-1.5">
          <label htmlFor={`${id}-reason`} className="block text-sm font-medium">
            {t("return.label")}
          </label>
          <textarea
            ref={textareaRef}
            id={`${id}-reason`}
            maxLength={MAX_TEXT}
            rows={3}
            value={reason}
            required
            aria-invalid={error || undefined}
            aria-describedby={`${id}-hint${error ? ` ${id}-error` : ""}`}
            placeholder={t("return.placeholder")}
            onChange={(e) => {
              setReason(e.target.value);
              if (error && e.target.value.trim()) setError(false);
            }}
            className={`${field} min-h-20 resize-y`}
          />
          {error && (
            <p
              id={`${id}-error`}
              role="alert"
              className="text-sm text-danger-fg"
            >
              {t("return.required")}
            </p>
          )}
          <p id={`${id}-hint`} className="text-xs text-fg-muted">
            {t("return.hint")}
          </p>
        </div>
        <Button type="submit" className="w-full">
          <Undo2 aria-hidden="true" className="size-4 rtl:-scale-x-100" />
          {t("return.submit")}
        </Button>
      </form>
    </details>
  );
}
