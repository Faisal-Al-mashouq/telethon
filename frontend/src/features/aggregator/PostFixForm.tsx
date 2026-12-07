"use client";

import { CircleCheck } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { HumanStamp } from "@/components/domain/HumanStamp";
import { Button } from "@/components/ui/Button";
import { MAX_TEXT } from "@/data/commands";
import type { AggregatorCase } from "@/data/types";
import { useLocale, useT } from "@/i18n/I18nProvider";
import { formatDuration } from "@/lib/format";
import { useDemo, whenApplied } from "@/store/demo";
import { fixMessage } from "./select";

/** The portal team's own account; the agent posts as itself over MCP. */
export const PORTAL_USER = "nova-ops";

const field =
  "w-full rounded-md border border-line-input bg-surface px-2.5 py-1.5 text-base text-fg shadow-e1 outline-none placeholder:text-fg-subtle focus-visible:border-accent focus-visible:shadow-ring-accent aria-invalid:border-danger";

/** Posting the fix stops the timer and starts the customer updates. Closed once the case is fixed. */
export function PostFixForm({ ac }: { ac: AggregatorCase }) {
  const t = useT("aggregator");
  const tc = useT("common");
  const { locale } = useLocale();
  const postFix = useDemo((s) => s.postFix);
  const [note, setNote] = useState("");
  const [error, setError] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const doneRef = useRef<HTMLDivElement>(null);
  const id = useId();

  if (ac.status === "fixed") {
    const fix = fixMessage(ac);
    const took = formatDuration(
      (ac.stoppedAt ?? ac.sentAt) - ac.sentAt,
      locale,
    );
    return (
      <div
        ref={doneRef}
        tabIndex={-1}
        className="space-y-2 rounded-lg border border-success-line bg-success-soft p-4 outline-none"
      >
        <h2 className="flex items-center gap-2 text-md font-semibold text-success-fg">
          <CircleCheck aria-hidden="true" className="size-4" />
          {t("fix.postedTitle")}
        </h2>
        <p className="text-sm text-fg">
          {t("fix.postedBody", {
            time: took,
            customers: tc("customers", { count: ac.customerCount }),
          })}
        </p>
        {fix && <HumanStamp by={fix.author} at={fix.at} />}
      </div>
    );
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const text = note.trim();
    if (!text) {
      setError(true);
      textareaRef.current?.focus();
      return;
    }
    whenApplied(postFix(ac.id, PORTAL_USER, text), () => {
      const after = useDemo.getState().data.aggregatorCases[ac.id];
      const took = formatDuration(
        (after?.stoppedAt ?? ac.sentAt) - ac.sentAt,
        locale,
      );
      toast.success(t("fix.toast", { time: took }));
      requestAnimationFrame(() => doneRef.current?.focus());
    });
  };

  return (
    <form
      noValidate
      onSubmit={submit}
      aria-labelledby={`${id}-heading`}
      className="space-y-3 rounded-lg border border-line bg-surface p-4 shadow-e1"
    >
      <h2 id={`${id}-heading`} className="text-md font-semibold">
        {t("fix.heading")}
      </h2>
      <div className="space-y-1.5">
        <label htmlFor={`${id}-note`} className="block text-sm font-medium">
          {t("fix.label")}
        </label>
        <textarea
          ref={textareaRef}
          id={`${id}-note`}
          maxLength={MAX_TEXT}
          rows={4}
          value={note}
          required
          aria-invalid={error || undefined}
          aria-describedby={`${id}-hint${error ? ` ${id}-error` : ""}`}
          placeholder={t("fix.placeholder")}
          onChange={(e) => {
            setNote(e.target.value);
            if (error && e.target.value.trim()) setError(false);
          }}
          className={`${field} min-h-24 resize-y`}
        />
        {error && (
          <p id={`${id}-error`} role="alert" className="text-sm text-danger-fg">
            {t("fix.required")}
          </p>
        )}
        <p id={`${id}-hint`} className="text-xs text-fg-muted">
          {t("fix.hint")}
        </p>
      </div>
      <Button type="submit" variant="primary" className="w-full">
        {t("fix.submit")}
      </Button>
    </form>
  );
}
