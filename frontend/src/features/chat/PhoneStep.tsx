"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { chatCustomer } from "@/data/fixtures";
import { Button } from "@/components/ui/Button";
import { useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { formatPhone, isolate, normalizePhone } from "./conversation";

/** "+966 55 214 7731" without the country code, the way a customer types it. */
const demoLocal = formatPhone(chatCustomer.phone).replace(/^\+966\s/, "");

/** Asks for the account's mobile number. The +966 prefix is fixed; the field stays LTR. */
export function PhoneStep({ onSubmit }: { onSubmit: (phone: string) => void }) {
  const t = useT("chat");
  const id = useId();
  const [value, setValue] = useState("");
  const [invalid, setInvalid] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  // The composer goes quiet at this step, so the number field takes over the keyboard.
  useEffect(() => {
    input.current?.focus({ preventScroll: true });
  }, []);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const phone = normalizePhone(value);
    if (!phone) {
      setInvalid(true);
      return;
    }
    onSubmit(formatPhone(phone));
  };

  return (
    <form
      onSubmit={submit}
      noValidate
      className="rounded-lg border border-line bg-surface p-3 shadow-e1"
    >
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {t("phone.label")}
      </label>
      <div className="flex gap-2">
        <div
          dir="ltr"
          className={cn(
            "flex h-11 min-w-0 flex-1 items-center rounded-md border border-line-strong bg-surface focus-within:border-accent focus-within:shadow-ring-accent",
            invalid && "border-danger",
          )}
        >
          <span
            className="tabular flex h-full items-center border-e border-line ps-3 pe-2.5 text-md text-fg-muted"
            title={t("phone.country")}
          >
            +966
          </span>
          <input
            ref={input}
            id={id}
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            enterKeyHint="send"
            placeholder={t("phone.placeholder")}
            value={value}
            aria-invalid={invalid || undefined}
            aria-describedby={invalid ? `${id}-error` : `${id}-hint`}
            onChange={(e) => {
              setValue(e.target.value);
              setInvalid(false);
            }}
            className="tabular h-full min-w-0 flex-1 bg-transparent px-2.5 text-md outline-none placeholder:text-fg-subtle"
          />
        </div>
        <Button type="submit" variant="primary" className="h-11 px-4 text-md">
          {t("phone.submit")}
        </Button>
      </div>
      {invalid ? (
        <p id={`${id}-error`} className="mt-2 text-sm text-danger-fg">
          {t("phone.invalid")}
        </p>
      ) : (
        <p
          id={`${id}-hint`}
          className="mt-1 flex flex-wrap items-center gap-x-1 text-sm text-fg-muted"
        >
          <span className="tabular">
            {t("phone.demo", {
              phone: isolate(formatPhone(chatCustomer.phone)),
            })}
          </span>
          <button
            type="button"
            onClick={() => {
              setValue(demoLocal);
              setInvalid(false);
            }}
            className="-my-1 inline-flex min-h-11 items-center rounded-sm px-1.5 font-medium text-accent-fg underline underline-offset-3 hover:text-accent-hover"
          >
            {t("phone.useDemo")}
          </button>
        </p>
      )}
    </form>
  );
}
