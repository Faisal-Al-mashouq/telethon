// L0's side of the chat as pure rules: validate the phone number, find the order the customer
// means from their own words, and decide L0's next turn. A real L0 model replaces `l0Reply`.

import type {
  ChatMessage,
  ChatSession,
  ChatStep,
  Locale,
  Order,
} from "@/data/types";

export const CODE_LENGTH = 6;
export const RESEND_SECONDS = 30;

const SAUDI_MOBILE = /^5\d{8}$/;

/** "+966 55 214 7731", "0552147731" or "552147731" → "+966552147731"; anything else → null. */
export function normalizePhone(input: string): string | null {
  const compact = input.replace(/[\s()-]/g, "");
  if (!/^\+?\d+$/.test(compact)) return null;
  const local = compact.replace(/^\+?966/, "").replace(/^0(?=5)/, "");
  return SAUDI_MOBILE.test(local) ? `+966${local}` : null;
}

/** "+966552147731" → "+966 55 214 7731". */
export function formatPhone(e164: string): string {
  const m = /^\+966(\d{2})(\d{3})(\d{4})$/.exec(e164);
  return m ? `+966 ${m[1]} ${m[2]} ${m[3]}` : e164;
}

/**
 * Wrap a value dropped into a sentence (a phone number, a code) in Unicode isolates. Inside
 * Arabic text, "+966 55 214 7731" would otherwise read right to left group by group. Spaces
 * become non-breaking: a number split across two lines reads out of order in Arabic.
 */
export function isolate(text: string): string {
  return `\u2068${text.replace(/ /g, "\u00a0")}\u2069`;
}

const ARABIC = /[؀-ۿ]/g;
const LATIN = /[A-Za-z]/g;

/** The language a customer wrote in, by script; the UI language when it can't tell. */
export function detectLocale(text: string, fallback: Locale): Locale {
  const arabic = text.match(ARABIC)?.length ?? 0;
  const latin = text.match(LATIN)?.length ?? 0;
  if (arabic === 0 && latin === 0) return fallback;
  return arabic >= latin ? "ar" : "en";
}

// ---------------------------------------------------------------- order matching

/** Words too common in complaints to say anything about which order is meant. */
const STOPWORDS = new Set([
  ...["the", "and", "for", "but", "not", "you", "your", "with", "this", "that"],
  ...[
    "then",
    "from",
    "have",
    "has",
    "was",
    "are",
    "can",
    "won",
    "isn",
    "doesn",
  ],
  ...["don", "didn", "says", "just", "got", "all", "any", "now", "out", "its"],
  ...["number", "other", "paid", "pay", "bought", "sar", "riyal", "riyals"],
  ...["order", "wrong", "working", "work", "something", "account", "app"],
  ...["ريال", "ريالا", "بلا", "قبل", "طلب", "رقم", "رقمي", "لرقمك", "دفعت"],
  ...["التطبيق", "يقول", "بعدين", "الحين"],
]);

/** Lowercase, unify Arabic letter forms and drop the definite article so "الشريحة" meets "شريحة". */
function normalizeWord(word: string): string {
  // The article goes first: after unifying alef forms, "إلكترونية" would look like it had one.
  return word
    .toLowerCase()
    .replace(/[ً-ْـ]/g, "")
    .replace(/^(ال|لل)(?=.{3,})/, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي");
}

function words(text: string): string[] {
  return text.match(/[\p{L}\p{N}]+/gu) ?? [];
}

function keywords(order: Order): Set<string> {
  const text = [
    order.product.en,
    order.product.ar,
    order.plainLabel.en,
    order.plainLabel.ar,
  ];
  return new Set(words(text.join(" ")).map(normalizeWord));
}

export interface OrderMatch {
  order: Order;
  /** The customer's own words that point at this order. */
  matched: string[];
}

export interface OrderRanking {
  /** The cards to show: the best match first, or the two newest orders when unsure. */
  shown: OrderMatch[];
  /** Set only when one order clearly matches the description. */
  best?: OrderMatch;
  /** How sure L0 is about `best`, 0 to 1. Below 0.6 when it can't tell. */
  confidence: number;
}

/** One distinctive word is a good sign; each further one adds less. Unsure stays low. */
function matchConfidence(best: OrderMatch | undefined): number {
  if (!best) return 0.45;
  return Math.min(0.95, 0.84 + 0.06 * (best.matched.length - 1));
}

export function rankOrders(text: string, orders: Order[]): OrderRanking {
  const said = words(text).filter((w) => {
    const n = normalizeWord(w);
    return (
      n.length >= 3 && !STOPWORDS.has(n) && !STOPWORDS.has(w.toLowerCase())
    );
  });
  const newest = [...orders].sort(
    (a, b) => a.purchasedMinutesAgo - b.purchasedMinutesAgo,
  );
  const scored = newest
    .map((order) => {
      const known = keywords(order);
      const matched = [
        ...new Set(said.filter((w) => known.has(normalizeWord(w)))),
      ];
      return { order, matched };
    })
    .sort((a, b) => b.matched.length - a.matched.length);

  const [first, second] = scored;
  const clear =
    first !== undefined &&
    first.matched.length > 0 &&
    first.matched.length > (second?.matched.length ?? 0);
  if (!clear) {
    return {
      shown: newest.slice(0, 2).map((order) => ({ order, matched: [] })),
      confidence: matchConfidence(undefined),
    };
  }
  const runnerUp = newest.find((o) => o.id !== first.order.id);
  return {
    best: first,
    confidence: matchConfidence(first),
    shown: [first, ...(runnerUp ? [{ order: runnerUp, matched: [] }] : [])],
  };
}

// ---------------------------------------------------------------- L0's turns

export type NewMessage = Omit<ChatMessage, "id" | "at">;

export interface L0Turn {
  messages: NewMessage[];
  step?: ChatStep;
  /** Open a case for this order: L0 couldn't solve it. */
  escalate?: { orderId: string; text: string; locale: Locale };
  /** L0 is searching the customer's orders, so the wait reads "Looking up your orders…". */
  searching?: boolean;
}

/**
 * What the customer said was wrong, in their own words: everything they wrote before L0 asked for
 * their number (a model-backed L0 may answer a question or two first), else their first message.
 */
export function problemText(session: ChatSession): string {
  const asked = session.messages.findIndex(
    (m) => m.from === "l0" && m.widget === "phone",
  );
  const said = session.messages.filter((m) => m.from === "customer" && m.text);
  if (asked < 0) return said[0]?.text ?? "";
  return session.messages
    .slice(0, asked)
    .filter((m) => m.from === "customer" && m.text)
    .map((m) => m.text)
    .join(" ");
}

/** L0's reply to the customer's latest message, or null when it's the customer's turn. */
export function l0Reply(
  session: ChatSession,
  orders: Order[],
  locale: Locale,
): L0Turn | null {
  const last = session.messages.at(-1);
  if (!last || last.from !== "customer") return null;

  switch (session.step) {
    case "describe":
      return {
        messages: [{ from: "l0", textKey: "l0.askPhone", widget: "phone" }],
        step: "phone",
      };
    case "phone":
      return {
        messages: [
          {
            from: "l0",
            textKey: "l0.codeSent",
            vars: { phone: last.text ?? "" },
            widget: "code",
          },
        ],
        step: "code",
      };
    case "code": {
      const { best } = rankOrders(problemText(session), orders);
      return {
        messages: [
          { from: "l0", textKey: "l0.verified" },
          {
            from: "l0",
            textKey: best ? "l0.foundOne" : "l0.notSure",
            widget: "orders",
          },
        ],
        step: "order",
        searching: true,
      };
    }
    case "order": {
      const orderId = last.vars?.orderId;
      if (!orderId) return null;
      const text = problemText(session);
      const wrote = detectLocale(text, locale);
      return {
        messages: [
          {
            from: "l0",
            textKey: wrote === "ar" ? "l0.escalatedAr" : "l0.escalatedEn",
            widget: "tracker",
          },
        ],
        escalate: { orderId, text, locale: wrote },
      };
    }
    case "escalated":
      return { messages: [{ from: "l0", textKey: "l0.noted" }] };
  }
}
