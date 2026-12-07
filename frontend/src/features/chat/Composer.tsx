"use client";

import { SendHorizontal } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";
import { MAX_TEXT } from "@/data/commands";
import { useT } from "@/i18n/I18nProvider";

export interface Suggestion {
  id: string;
  label: string;
  /** What the chip puts in the box: a fuller description the customer can edit. */
  text: string;
}

/** The message box. Suggestions prefill it; nothing is sent until the customer sends. */
export function Composer({
  onSend,
  disabled,
  placeholder,
  suggestions,
}: {
  onSend: (text: string) => void;
  disabled?: boolean;
  placeholder: string;
  suggestions?: Suggestion[];
}) {
  const t = useT("chat");
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState("");
  const text = draft.trim();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text || disabled) return;
    onSend(text);
    setDraft("");
  };

  return (
    <div className="flex flex-col gap-2">
      {suggestions && suggestions.length > 0 && (
        <div role="group" aria-labelledby={`${id}-suggest`}>
          <p id={`${id}-suggest`} className="sr-only">
            {t("suggest.label")}
          </p>
          <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5">
            {suggestions.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setDraft(s.text);
                  input.current?.focus();
                }}
                className="inline-flex h-11 shrink-0 items-center rounded-full border border-accent-line bg-accent-soft px-3 text-sm font-medium text-accent-fg transition-colors hover:border-accent"
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      )}
      <form onSubmit={submit} className="flex items-center gap-2">
        <label htmlFor={id} className="sr-only">
          {t("composer.label")}
        </label>
        <input
          ref={input}
          id={id}
          type="text"
          maxLength={MAX_TEXT}
          dir="auto"
          autoComplete="off"
          enterKeyHint="send"
          disabled={disabled}
          placeholder={placeholder}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          className="h-11 min-w-0 flex-1 rounded-full border border-line-input bg-surface px-4 text-md outline-none placeholder:text-fg-subtle focus:border-accent focus:shadow-ring-accent disabled:cursor-not-allowed disabled:bg-sunk"
        />
        <button
          type="submit"
          aria-label={t("composer.send")}
          disabled={disabled || !text}
          className="grid size-11 shrink-0 place-items-center rounded-full bg-accent text-on-accent shadow-e1 transition-[background-color,transform] duration-150 hover:not-disabled:bg-accent-hover active:not-disabled:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <SendHorizontal aria-hidden className="size-5 rtl:-scale-x-100" />
        </button>
      </form>
    </div>
  );
}
