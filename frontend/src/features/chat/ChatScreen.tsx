"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useScreenState } from "@/components/app/useScreenState";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatePanel } from "@/components/ui/StatePanel";
import { initialChat } from "@/data/engine";
import { customerStatus } from "@/data/selectors";
import { scenarios } from "@/data/scenarios";
import type { ChatMessage, Order, ScenarioId } from "@/data/types";
import { useL, useLocale, useT } from "@/i18n/I18nProvider";
import { useNow } from "@/store/clock";
import { useDemo, whenApplied, type ActionResult } from "@/store/demo";
import { CallView } from "./CallView";
import { ChatHeader } from "./ChatHeader";
import { CodeStep } from "./CodeStep";
import { Composer, type Suggestion } from "./Composer";
import {
  detectLocale,
  l0Reply,
  problemText,
  rankOrders,
  type NewMessage,
} from "./conversation";
import { modelAvailable, remoteL0Turn, usesModel } from "./l0Remote";
import { MessageBubble, TypingBubble, UpdateBubble } from "./MessageBubble";
import { OrderPicker } from "./OrderPicker";
import { PhoneStep } from "./PhoneStep";
import {
  chatCase,
  customerOrders,
  threadItems,
  type ThreadItem,
} from "./select";
import { StatusTracker } from "./StatusTracker";
import { callScript, type CallContext } from "./voice";

/** Problems customers often bring, and the scenario whose words fill the box. */
const suggestions: {
  id: "esim" | "payment" | "bundle";
  scenario: ScenarioId;
}[] = [
  { id: "esim", scenario: 5 },
  { id: "payment", scenario: 1 },
  { id: "bundle", scenario: 3 },
];

/**
 * Run a store action, then `then` once it has taken effect, or `failed` if it didn't (the step can
 * then be retried).
 */
type Attempt = (
  action: () => ActionResult,
  then?: () => void,
  failed?: () => void,
) => void;

/**
 * Keeps the chat honest when the server doesn't take a step: the step that failed (and nothing
 * after it) can be run again with `retryFailed`. Locally every step succeeds at once.
 */
function useAttempt() {
  const [retryFailed, setRetryFailed] = useState<(() => void) | null>(null);
  const attempt: Attempt = useCallback(function run(action, then, failed) {
    whenApplied(
      action(),
      () => {
        setRetryFailed(null);
        then?.();
      },
      () => {
        failed?.();
        setRetryFailed(() => () => run(action, then, failed));
      },
    );
  }, []);
  return { attempt, retryFailed };
}

/** The customer's front door: L0 in a chat, with a voice call one tap away. */
export function ChatScreen({ replyDelayMs = 900 }: { replyDelayMs?: number }) {
  const { state, retry } = useScreenState();
  const { attempt, retryFailed } = useAttempt();
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const t = useT("chat");
  const view = params.get("view") === "call" ? "call" : "chat";

  const showView = (next: "chat" | "call") => {
    const query = new URLSearchParams(params.toString());
    if (next === "call") query.set("view", "call");
    else query.delete("view");
    const q = query.toString();
    router.replace(`${pathname}${q ? `?${q}` : ""}`, { scroll: false });
  };

  const startOver = () => {
    attempt(() => useDemo.getState().chatReset());
    if (view === "call") showView("chat");
  };

  let body;
  if (state === "loading") {
    body = (
      <div
        role="status"
        aria-label={t("states.loading")}
        className="flex flex-1 flex-col gap-3 px-3 py-4"
      >
        <Skeleton className="h-20 w-4/5 rounded-xl" />
        <Skeleton className="ms-auto h-11 w-3/5 rounded-xl" />
        <Skeleton className="h-14 w-2/3 rounded-xl" />
      </div>
    );
  } else if (state === "error") {
    body = <StatePanel kind="error" onRetry={retry} className="flex-1" />;
  } else if (view === "call") {
    body = <CallPane onClose={() => showView("chat")} attempt={attempt} />;
  } else {
    body = (
      <Conversation
        replyDelayMs={replyDelayMs}
        fresh={state === "empty"}
        onLeaveFresh={retry}
        attempt={attempt}
        retryFailed={retryFailed}
      />
    );
  }

  return (
    // Below md the chat is the page; from md it fills the PhoneFrame the chat page wraps it in.
    <div
      data-chat-root
      className="mx-auto flex h-[calc(100dvh-var(--presenter-h))] w-full max-w-md flex-col bg-canvas md:h-full md:max-w-none"
    >
      <ChatHeader
        inCall={view === "call"}
        onCall={
          state === "ready" || state === "empty"
            ? () => showView("call")
            : undefined
        }
        onStartOver={startOver}
      />
      <main id="main" className="flex min-h-0 flex-1 flex-col">
        {body}
      </main>
    </div>
  );
}

function itemKey(item: ThreadItem): string {
  return item.kind === "update" ? item.update.id : item.message.id;
}

function Conversation({
  replyDelayMs,
  fresh,
  onLeaveFresh,
  attempt,
  retryFailed,
}: {
  replyDelayMs: number;
  /** The forced empty state: a brand-new conversation, whatever is stored. */
  fresh: boolean;
  onLeaveFresh: () => void;
  attempt: Attempt;
  /** Set when the last step didn't reach the server: runs it again. */
  retryFailed: (() => void) | null;
}) {
  const t = useT("chat");
  const tc = useT("common");
  const l = useL();
  const { locale } = useLocale();
  const now = useNow();
  const data = useDemo((s) => s.data);
  const orders = useMemo(() => customerOrders(data), [data]);
  const session = useMemo(
    () => (fresh ? initialChat() : data.chat),
    [fresh, data],
  );
  const items: ThreadItem[] = useMemo(
    () =>
      fresh
        ? session.messages.map((message) => ({ kind: "message", message }))
        : threadItems(data),
    [fresh, session, data],
  );
  const theCase = fresh ? undefined : chatCase(data);

  const last = session.messages.at(-1);
  const awaiting =
    !fresh && !retryFailed && l0Reply(session, orders, locale) !== null;
  const searching = awaiting && session.step === "code";
  const lastId = last?.id;
  // What was on screen when the chat opened sits still; anything that arrives after rises in.
  const [onScreen] = useState(
    () => new Set([...items.map(itemKey), ...(awaiting ? ["typing"] : [])]),
  );
  const enter = (key: string) =>
    onScreen.has(key) ? undefined : "animate-enter [--enter-rise:8px]";

  // L0 answers the customer's latest message after a short, human pause. Driven by the stored
  // conversation, so a reload mid-wait still gets its reply.
  // With a backend, the open turns go to its model, asked at once: the server writes L0's answer
  // into the chat itself (no browser can speak in L0's voice), no sooner than the pause. No answer
  // falls back to the rules. A rule turn names the message it answers, so when two tabs (or the
  // server) answer the same message, only the first lands.
  useEffect(() => {
    if (!awaiting || !lastId) return;
    let cancelled = false;
    const pause = searching ? replyDelayMs * 1.6 : replyDelayMs;
    const answer = () => {
      if (cancelled) return;
      const store = useDemo.getState();
      const { chat } = store.data;
      if (chat.messages.at(-1)?.id !== lastId) return;
      const turn = l0Reply(chat, customerOrders(store.data), locale);
      if (!turn) return;
      const { escalate, step } = turn;
      // The reply waits for the escalation, so L0 never says the case was passed on when it wasn't.
      const reply = () =>
        attempt(() =>
          store.chatAppend(turn.messages, { replyTo: lastId, step }),
        );
      if (escalate)
        attempt(() => store.escalate({ ...escalate, channel: "chat" }), reply);
      else reply();
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (modelAvailable() && usesModel(useDemo.getState().data.chat.step)) {
      void remoteL0Turn(locale, { delayMs: pause }).then((said) => {
        if (!said) answer();
      });
    } else timer = setTimeout(answer, pause);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [awaiting, lastId, searching, locale, replyDelayMs, attempt]);

  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [items.length, awaiting]);

  // One message at a time: a double tap on an order or the phone's submit sends it once, even
  // while the server has yet to answer and the widget is still on screen.
  const sending = useRef(false);
  const send = (message: NewMessage) => {
    if (sending.current) return;
    sending.current = true;
    const done = () => {
      sending.current = false;
    };
    const store = useDemo.getState();
    const post = () => attempt(() => store.chatAppend([message]), done, done);
    if (fresh) {
      attempt(() => store.chatReset(), post, done);
      onLeaveFresh();
    } else post();
  };

  const lastTrackerId = session.messages.findLast(
    (m) => m.widget === "tracker",
  )?.id;
  const widget = (m: ChatMessage) => {
    const active = m.id === lastId;
    switch (m.widget) {
      case "phone":
        return (
          active && (
            <PhoneStep
              onSubmit={(phone) => send({ from: "customer", text: phone })}
            />
          )
        );
      case "code":
        return (
          active && (
            <CodeStep
              onVerified={() =>
                send({ from: "customer", textKey: "customer.codeEntered" })
              }
            />
          )
        );
      case "orders":
        return (
          active && (
            <OrderPicker
              ranking={rankOrders(problemText(session), orders)}
              onPick={(order: Order) =>
                send({
                  from: "customer",
                  text: order.plainLabel[locale],
                  vars: { orderId: order.id },
                })
              }
            />
          )
        );
      case "tracker":
        return (
          m.id === lastTrackerId &&
          theCase && (
            <StatusTracker
              status={customerStatus(theCase, now)}
              language={theCase.statement.locale}
            />
          )
        );
      default:
        return null;
    }
  };

  const step = session.step;
  const open = step === "describe" || step === "escalated";
  const firstContact =
    step === "describe" && !session.messages.some((m) => m.from === "customer");

  return (
    <>
      <div
        ref={scroller}
        role="log"
        aria-live="polite"
        aria-label={t("log.label")}
        tabIndex={0}
        className="min-h-0 flex-1 overflow-y-auto scroll-smooth px-3 py-4 focus-visible:-outline-offset-2"
      >
        <div className="flex flex-col gap-3">
          {items.map((item) => (
            <div key={itemKey(item)} className={enter(itemKey(item))}>
              {item.kind === "update" ? (
                <UpdateBubble update={item.update} />
              ) : (
                <MessageBubble message={item.message} orders={orders}>
                  {widget(item.message) || null}
                </MessageBubble>
              )}
            </div>
          ))}
          {awaiting && (
            <div className={enter("typing")}>
              <TypingBubble searching={searching} />
            </div>
          )}
        </div>
      </div>
      <div className="shrink-0 border-t border-line bg-surface px-3 pt-2.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        {retryFailed && (
          <div
            role="alert"
            className="mb-2 flex items-center justify-between gap-3 text-sm text-danger-fg"
          >
            <p className="text-pretty">{t("error.failed")}</p>
            <button
              type="button"
              onClick={retryFailed}
              className="inline-flex min-h-11 shrink-0 items-center rounded-sm px-1 font-medium text-accent-fg underline underline-offset-3 hover:text-accent-hover"
            >
              {tc("states.retry")}
            </button>
          </div>
        )}
        <Composer
          key={step}
          onSend={(text) => send({ from: "customer", text })}
          disabled={!open}
          placeholder={
            step === "describe"
              ? t("composer.placeholder")
              : open
                ? t("composer.placeholderLater")
                : t("composer.placeholderWidget")
          }
          suggestions={
            firstContact
              ? suggestions.map((s): Suggestion => ({
                  id: s.id,
                  label: t(`suggest.${s.id}`),
                  text: l(scenarios[s.scenario].customerStatement),
                }))
              : undefined
          }
        />
        <p className="mt-1.5 flex min-h-5 items-center text-xs text-fg-subtle in-data-[presenter=closed]:min-h-14 in-data-[presenter=closed]:pe-20">
          {t("footer")}
        </p>
      </div>
    </>
  );
}

/** The voice view. What the call is about is fixed when it starts. */
function CallPane({
  onClose,
  attempt,
}: {
  onClose: () => void;
  attempt: Attempt;
}) {
  const t = useT("chat");
  const l = useL();
  const { locale } = useLocale();
  const now = useNow();
  const data = useDemo((s) => s.data);
  const orders = useMemo(() => customerOrders(data), [data]);

  const [context] = useState((): CallContext => {
    const open = chatCase(data);
    if (open) {
      return {
        locale,
        mode: "status",
        status: t(`tracker.detail.${customerStatus(open, now)}`),
      };
    }
    const said = callScript({ locale, mode: "report" }).find(
      (x) => x.speaker === "customer",
    );
    const order = rankOrders(said?.text ?? "", orders).best?.order ?? orders[0];
    return {
      locale,
      mode: "report",
      orderLabel: order ? l(order.plainLabel) : undefined,
    };
  });

  const onEnd = ({
    completed,
    statement,
  }: {
    completed: boolean;
    statement: string;
  }) => {
    if (!completed) {
      onClose();
      return;
    }
    const store = useDemo.getState();
    if (context.mode !== "report" || store.data.chat.caseId) return;
    const order = rankOrders(statement, orders).best?.order ?? orders[0];
    if (!order) return;
    const escalate = () =>
      attempt(
        () =>
          store.escalate({
            orderId: order.id,
            text: statement,
            locale: detectLocale(statement, locale),
            channel: "voice",
          }),
        () =>
          attempt(() =>
            store.chatAppend([
              { from: "customer", text: statement },
              { from: "l0", textKey: "l0.fromCall", widget: "tracker" },
            ]),
          ),
      );
    // The call verified the caller by their number and they confirmed the order: the chat's order
    // step, which the server requires before it opens a case for a customer.
    attempt(() => store.chatStep("order"), escalate);
  };

  return <CallView context={context} onEnd={onEnd} onBack={onClose} />;
}
