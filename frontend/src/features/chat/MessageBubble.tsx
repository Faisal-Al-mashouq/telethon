"use client";

import { BellRing, Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import type { ChatMessage, CustomerNotification, Order } from "@/data/types";
import type { MessageKey } from "@/i18n/messages";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { formatClock } from "@/lib/format";
import { isolate } from "./conversation";

type From = ChatMessage["from"];

function isolateAll(vars: Record<string, string> | undefined) {
  if (!vars) return undefined;
  return Object.fromEntries(
    Object.entries(vars).map(([k, v]) => [k, isolate(v)]),
  );
}

/** One row in the log: who said it (for screen readers), then the bubble, then any widget. */
function Row({
  from,
  label,
  children,
  below,
}: {
  from: From;
  label: string;
  children: ReactNode;
  below?: ReactNode;
}) {
  const mine = from === "customer";
  return (
    <div
      data-from={from}
      className={cn(
        "flex flex-col gap-2",
        mine ? "items-end ps-10" : "items-start pe-6",
      )}
    >
      <span className="sr-only">{label}: </span>
      {children}
      {/* Widgets sit inside the live log but aren't news: their controls shouldn't be read out. */}
      {below && (
        <div aria-live="off" className="w-full">
          {below}
        </div>
      )}
    </div>
  );
}

const bubble = {
  l0: "rounded-xl rounded-ss-sm border border-line bg-surface px-3.5 py-2.5 text-md text-fg shadow-e1",
  customer:
    "rounded-xl rounded-se-sm bg-accent px-3.5 py-2.5 text-md text-on-accent",
};

export function MessageBubble({
  message,
  orders,
  children,
}: {
  message: ChatMessage;
  /** To name an order the customer picked in the current language. */
  orders?: Order[];
  children?: ReactNode;
}) {
  const t = useT("chat");
  const l = useL();
  const picked = message.vars?.orderId
    ? orders?.find((o) => o.id === message.vars?.orderId)
    : undefined;
  const text = picked
    ? l(picked.plainLabel)
    : message.textKey
      ? t(message.textKey as MessageKey<"chat">, isolateAll(message.vars))
      : (message.text ?? "");
  const mine = message.from === "customer";

  return (
    <Row
      from={message.from}
      label={mine ? t("log.you") : t("log.assistant")}
      below={children}
    >
      <p
        dir={message.textKey || picked ? undefined : "auto"}
        className={cn(
          "max-w-full break-words whitespace-pre-wrap",
          bubble[message.from],
        )}
      >
        {text}
      </p>
    </Row>
  );
}

/** L0 is working on a reply. Three still dots under reduced motion. */
export function TypingBubble({ searching }: { searching?: boolean }) {
  const t = useT("chat");
  return (
    <Row from="l0" label={t("log.assistant")}>
      <div
        role="status"
        aria-label={searching ? t("log.searching") : t("log.typing")}
        className={cn(bubble.l0, "flex items-center gap-2 text-fg-muted")}
      >
        {searching && (
          <>
            <Sparkles aria-hidden className="size-4 text-accent" />
            <span className="text-base">{t("log.searching")}</span>
          </>
        )}
        {!searching && (
          <span aria-hidden className="flex h-6 items-center gap-1">
            {[0, 150, 300].map((delay) => (
              <span
                key={delay}
                style={{ animationDelay: `${delay}ms` }}
                className="size-1.5 animate-pulse rounded-full bg-fg-subtle motion-reduce:animate-none"
              />
            ))}
          </span>
        )}
      </div>
    </Row>
  );
}

/** A status update sent about the customer's case, in the language it was sent in. */
export function UpdateBubble({ update }: { update: CustomerNotification }) {
  const t = useT("chat");
  const { locale } = useLocale();
  return (
    <Row from="l0" label={t("log.assistant")}>
      <div
        className={cn(
          bubble.l0,
          "max-w-full min-w-0 border-accent-line bg-accent-soft",
          update.kind === "fixed" && "border-success-line bg-success-soft",
        )}
      >
        <p className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-fg-muted">
          <BellRing aria-hidden className="size-3.5" />
          {t("log.update")}
          <span aria-hidden>·</span>
          <time className="tabular font-normal" dir="ltr">
            {formatClock(update.at, locale)}
          </time>
        </p>
        <p
          lang={update.locale}
          dir="auto"
          className="break-words whitespace-pre-wrap"
        >
          {update.body}
        </p>
      </div>
    </Row>
  );
}
