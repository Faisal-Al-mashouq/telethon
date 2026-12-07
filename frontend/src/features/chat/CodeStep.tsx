"use client";

import { OTPInput, REGEXP_ONLY_DIGITS } from "input-otp";
import { useEffect, useId, useRef, useState } from "react";
import { DEMO_OTP } from "@/data/fixtures";
import { useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { formatTimer } from "@/lib/format";
import { CODE_LENGTH, RESEND_SECONDS } from "./conversation";

/** The one-time code from the (mock) SMS. Six boxes, always LTR, with a resend countdown. */
export function CodeStep({ onVerified }: { onVerified: () => void }) {
  const t = useT("chat");
  const id = useId();
  const [value, setValue] = useState("");
  const [wrong, setWrong] = useState(false);
  const [left, setLeft] = useState(RESEND_SECONDS);
  const [sends, setSends] = useState(1);
  const input = useRef<HTMLInputElement>(null);
  const counting = left > 0;

  useEffect(() => {
    input.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (!counting) return;
    const timer = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(timer);
  }, [counting, sends]);

  const complete = (code: string) => {
    if (code === DEMO_OTP) {
      onVerified();
      return;
    }
    setWrong(true);
    setValue("");
  };

  return (
    <div className="rounded-lg border border-line bg-surface p-3 shadow-e1">
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {t("code.label")}
      </label>
      <div dir="ltr">
        <OTPInput
          ref={input}
          id={id}
          maxLength={CODE_LENGTH}
          pattern={REGEXP_ONLY_DIGITS}
          inputMode="numeric"
          autoComplete="one-time-code"
          enterKeyHint="done"
          value={value}
          onChange={(next) => {
            setValue(next);
            if (next) setWrong(false);
          }}
          onComplete={complete}
          aria-invalid={wrong || undefined}
          aria-describedby={wrong ? `${id}-error` : `${id}-hint`}
          containerClassName="flex items-center gap-1.5 has-disabled:opacity-50"
          className="text-md"
          render={({ slots }) => (
            <>
              {slots.map((slot, i) => (
                <div
                  key={i}
                  className={cn(
                    "tabular relative flex h-12 min-w-0 flex-1 items-center justify-center rounded-md border border-line-strong bg-surface text-lg font-semibold transition-[border-color,box-shadow] duration-150",
                    i === 3 && "ms-2",
                    slot.isActive && "border-accent shadow-ring-accent",
                    wrong && !slot.char && "border-danger-line",
                  )}
                >
                  {slot.char}
                  {slot.hasFakeCaret && (
                    <span
                      aria-hidden
                      className="h-5 w-px animate-pulse bg-fg motion-reduce:animate-none"
                    />
                  )}
                </div>
              ))}
            </>
          )}
        />
      </div>
      {wrong && (
        <p
          id={`${id}-error`}
          role="alert"
          className="mt-2 text-sm text-danger-fg"
        >
          {t("code.wrong")}
        </p>
      )}
      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 text-sm text-fg-muted">
        <p id={`${id}-hint`} className="tabular py-1">
          {t("code.demo", { code: DEMO_OTP })}
        </p>
        {left > 0 ? (
          <p className="tabular flex min-h-11 items-center">
            {t("code.resendIn", { time: formatTimer(left * 1000) })}
          </p>
        ) : (
          <button
            type="button"
            onClick={() => {
              setLeft(RESEND_SECONDS);
              setSends((n) => n + 1);
            }}
            className="inline-flex min-h-11 items-center rounded-sm px-1 font-medium text-accent-fg underline underline-offset-3 hover:text-accent-hover"
          >
            {t("code.resend")}
          </button>
        )}
      </div>
      {sends > 1 && (
        <p role="status" className="text-sm text-success-fg">
          {t("code.resent")}
        </p>
      )}
    </div>
  );
}
