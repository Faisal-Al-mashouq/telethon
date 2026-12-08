"use client";

import { useEffect, useMemo, useRef } from "react";
import { AiTag } from "@/components/domain/AiTag";
import { chatCustomer, chatOrders } from "@/data/fixtures";
import type { TrackerStatus } from "@/data/selectors";
import type { ChatMessage, CustomerNotification } from "@/data/types";
import { rankOrders } from "@/features/chat/conversation";
import {
  MessageBubble,
  TypingBubble,
  UpdateBubble,
} from "@/features/chat/MessageBubble";
import { OrderPicker } from "@/features/chat/OrderPicker";
import { StatusTracker } from "@/features/chat/StatusTracker";
import { I18nProvider, useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/cn";
import { HANA } from "../relayDriver";
import type { UpdateView } from "../stagedRelay";
import { CHAT_BEAT_MS } from "../steps";

/** Hana's number as the stage shows it: masked, never in full. */
export const MASKED_PHONE = "05• ••• ••31";
const ORDER = chatOrders.find((o) => o.id === HANA.orderId)!;
const TYPING_MS = 400;
/** The OTP boxes fill one every this many ms, starting this long after the code is sent. */
const OTP_STEP_MS = 60;
const OTP_START_MS = 150;

type Widget = "otp" | "orders" | "tracker";
interface Line {
  at: number;
  message: ChatMessage;
  widget?: Widget;
}

const line = (
  i: number,
  message: Omit<ChatMessage, "id" | "at">,
  widget?: Widget,
): Line => ({
  at: i * CHAT_BEAT_MS,
  message: { ...message, id: `stage-${i}`, at: 0 },
  widget,
});

/**
 * The scripted conversation (DEMO-FLOW.md §2.6), one beat (0.7 s) apart: Hana writes in Arabic,
 * L0 asks for her number, verifies her by SMS code, finds the order from her description and
 * opens the case. Her number is masked and the order is named only as she would name it.
 */
export const SCRIPT: readonly Line[] = [
  line(0, { from: "l0", textKey: "l0.greeting" }),
  line(1, { from: "customer", text: HANA.text }),
  line(2, { from: "l0", textKey: "l0.askPhone" }),
  line(3, { from: "customer", text: MASKED_PHONE }),
  line(
    4,
    { from: "l0", textKey: "l0.codeSent", vars: { phone: MASKED_PHONE } },
    "otp",
  ),
  line(5, { from: "customer", textKey: "customer.codeEntered" }),
  line(5.5, { from: "l0", textKey: "l0.verified" }),
  line(6.5, { from: "l0", textKey: "l0.foundOne" }, "orders"),
  line(7.5, { from: "customer", text: ORDER.plainLabel.ar }),
  line(8.5, { from: "l0", textKey: "l0.escalatedAr" }, "tracker"),
];
/** When the last line lands. */
export const SCRIPT_END_MS = SCRIPT[SCRIPT.length - 1].at;

function OtpBoxes({ filled }: { filled: number }) {
  return (
    <div dir="ltr" className="flex justify-center gap-1.5" data-otp>
      {Array.from({ length: 6 }, (_, i) => (
        <span
          key={i}
          className={cn(
            "grid h-11 w-9 place-items-center rounded-md border bg-surface text-lg",
            i < filled ? "border-accent" : "border-line-input",
          )}
        >
          {i < filled ? "•" : ""}
        </span>
      ))}
    </div>
  );
}

function toNotification(u: UpdateView): CustomerNotification {
  return {
    id: u.id,
    caseId: "stage",
    customerId: chatCustomer.id,
    locale: u.locale,
    kind: u.kind,
    body: u.body,
    at: u.at,
  };
}

function Conversation({
  reveal,
  updates,
  status,
}: {
  reveal: number;
  updates: UpdateView[];
  status: TrackerStatus;
}) {
  const t = useT("chat");
  const shown = SCRIPT.filter((l) => l.at <= reveal);
  const next = SCRIPT.find((l) => l.at > reveal);
  const typing = next?.message.from === "l0" && next.at - reveal <= TYPING_MS;
  const ranking = useMemo(() => rankOrders(HANA.text, chatOrders), []);
  const ranked = { ...ranking, shown: ranking.best ? [ranking.best] : [] };
  const lastId = shown.at(-1)?.message.id;
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const items = shown.length + updates.length + (typing ? 1 : 0);
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [items, status]);
  // Bubbles rise in and the tracker renders after the line lands, so the content keeps growing
  // after each append: stay pinned to the end while it does, so the frame ends on the tracker.
  useEffect(() => {
    const el = scroller.current;
    const inner = content.current;
    if (!el || !inner || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      el.scrollTop = el.scrollHeight;
    });
    observer.observe(inner);
    return () => observer.disconnect();
  }, []);

  const widget = (l: Line) => {
    const active = l.message.id === lastId;
    if (l.widget === "otp" && active) {
      const filled = Math.max(
        0,
        Math.min(6, Math.floor((reveal - l.at - OTP_START_MS) / OTP_STEP_MS)),
      );
      return <OtpBoxes filled={filled} />;
    }
    if (l.widget === "orders" && active)
      return <OrderPicker ranking={ranked} onPick={() => {}} />;
    if (l.widget === "tracker")
      return <StatusTracker status={status} language="ar" />;
    return null;
  };

  return (
    <>
      <header className="flex shrink-0 items-center gap-2 border-b border-line bg-surface px-3 py-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-md font-semibold">{t("header.name")}</p>
          <div className="flex items-center gap-1.5">
            <AiTag />
            <p className="truncate text-xs text-fg-muted">
              {t("header.status")}
            </p>
          </div>
        </div>
      </header>
      <div
        ref={scroller}
        role="log"
        aria-label={t("log.label")}
        className="min-h-0 flex-1 overflow-y-hidden px-3 py-3"
      >
        <div ref={content} className="flex flex-col gap-3">
          {shown.map((l) => (
            <div
              key={l.message.id}
              className="animate-enter [--enter-rise:8px]"
            >
              <MessageBubble message={l.message} orders={chatOrders}>
                {widget(l)}
              </MessageBubble>
            </div>
          ))}
          {updates.map((u) => (
            <div key={u.id} className="animate-enter [--enter-rise:8px]">
              <UpdateBubble update={toNotification(u)} />
            </div>
          ))}
          {typing && <TypingBubble />}
        </div>
      </div>
      <div className="shrink-0 border-t border-line bg-surface px-3 py-2.5">
        <p className="rounded-full border border-line-input px-4 py-2 text-base text-fg-subtle">
          {t("composer.placeholderLater")}
        </p>
      </div>
    </>
  );
}

/**
 * Hana's side of the story, on her phone, always in Arabic whatever the stage's language: the
 * scripted chat up to `reveal` ms, then the real updates she was sent, with her case tracker.
 * The stage follows the staff view, so the chat itself is always this script; nothing in it can
 * be clicked.
 */
export function StagePhoneChat({
  reveal,
  updates = [],
  status = "received",
  zoom = 1,
}: {
  reveal: number;
  updates?: UpdateView[];
  status?: TrackerStatus;
  /** Scales the phone's content up so it reads from the back of the room. */
  zoom?: number;
}) {
  return (
    <I18nProvider locale="ar">
      <div
        lang="ar"
        dir="rtl"
        inert
        data-stage-chat
        style={{ zoom }}
        className="flex min-h-0 flex-1 flex-col bg-canvas"
      >
        <Conversation reveal={reveal} updates={updates} status={status} />
      </div>
    </I18nProvider>
  );
}

/** When each thing L0 did shows on the phone: the frame's ticks land with it. */
export const L0_TICKS_AT = {
  language: SCRIPT[1].at,
  verified: SCRIPT[6].at,
  order: SCRIPT[8].at,
  case: SCRIPT[9].at,
} as const;
