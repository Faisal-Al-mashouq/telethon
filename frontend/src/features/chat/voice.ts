// The voice channel behind one small interface. This mock plays a scripted call on timers;
// a real HUMAIN voice backend replaces `startCall` and streams the same events.

import type { Locale } from "@/data/types";

export type Speaker = "customer" | "l0";

export interface TranscriptLine {
  id: string;
  speaker: Speaker;
  /** Grows word by word while the line is spoken. */
  text: string;
  final: boolean;
}

export interface ScriptLine {
  speaker: Speaker;
  text: string;
}

export interface CallContext {
  locale: Locale;
  /** `report`: a new problem. `status`: the caller already has a case and asks for news. */
  mode: "report" | "status";
  /** The order L0 asks about, in plain words. */
  orderLabel?: string;
  /** The case's current status, in plain words. */
  status?: string;
}

export interface CallHandlers {
  onConnected?: () => void;
  onLine: (line: TranscriptLine) => void;
  onSpeaking: (speaker: Speaker | null) => void;
  /** `statement` is the caller's own description of the problem, for the case. */
  onEnd: (result: { completed: boolean; statement: string }) => void;
}

export interface CallHandle {
  hangUp: () => void;
  setMuted: (muted: boolean) => void;
}

export const PACE = { connectMs: 1200, wordMs: 140, gapMs: 700 };

const l0 = (text: string): ScriptLine => ({ speaker: "l0", text });
const caller = (text: string): ScriptLine => ({ speaker: "customer", text });

/** What the mock call says. Scripted in both languages; the language follows the caller. */
export function callScript(ctx: CallContext): ScriptLine[] {
  const order = ctx.orderLabel ?? "";
  const status = ctx.status ?? "";
  if (ctx.locale === "ar") {
    return ctx.mode === "report"
      ? [
          l0("أهلًا بك في صوب، معك المساعد الذكي. كيف أقدر أساعدك؟"),
          caller(
            "الشريحة الإلكترونية ما تتفعل. أمسح الباركود وبعدين يطلع لي إن الملف ما يمكن تنزيله.",
          ),
          l0(
            `نأسف لذلك. تتصل من الرقم المسجل في حسابك، فتحققتُ منك. هل المقصود ${order} التي اشتريتها مساء أمس؟`,
          ),
          caller("إيه، هي."),
          l0(
            "شكرًا. لا أستطيع حلها خلال المكالمة، لذلك أحلتها إلى فريقنا المختص مع كل التفاصيل. ستصلك التحديثات في المحادثة وبرسالة نصية بالعربية.",
          ),
          caller("تمام، مشكور."),
          l0("العفو. مع السلامة."),
        ]
      : [
          l0("أهلًا بك في صوب، معك المساعد الذكي. كيف أقدر أساعدك؟"),
          caller("أتصل بخصوص الشريحة الإلكترونية. فيه أي جديد؟"),
          l0(`أرى حالتك المفتوحة من المحادثة. ${status}`),
          caller("طيب، بتبلغوني إذا انحلت؟"),
          l0("نعم، سأرسل التحديث في المحادثة وبرسالة نصية فور الإصلاح."),
          caller("تمام، مشكور."),
          l0("العفو. مع السلامة."),
        ];
  }
  return ctx.mode === "report"
    ? [
        l0("Hello, you've reached Soob. I'm the assistant. How can I help?"),
        caller(
          "Hi, my eSIM won't activate. The QR code scans, but then it says the profile can't be downloaded.",
        ),
        l0(
          `Sorry about that. You're calling from the number on your account, so you're verified. Is this about the ${order} you bought yesterday evening?`,
        ),
        caller("Yes, that one."),
        l0(
          "Thanks. I can't fix this on the call, so I've passed it to our specialist team with everything they need. You'll get updates in the chat and by SMS, in English.",
        ),
        caller("Great, thank you."),
        l0("You're welcome. Goodbye."),
      ]
    : [
        l0("Hello, you've reached Soob. I'm the assistant. How can I help?"),
        caller("Hi, I'm calling about my eSIM. Is there any news?"),
        l0(`I can see your open case from the chat. ${status}`),
        caller("Okay. Will you tell me when it's fixed?"),
        l0(
          "Yes. I'll send the update to the chat and by SMS as soon as it's fixed.",
        ),
        caller("Great, thank you."),
        l0("You're welcome. Goodbye."),
      ];
}

/** Place a (mock) call: connect, then speak the script line by line, streaming each word. */
export function startCall(
  ctx: CallContext,
  handlers: CallHandlers,
  pace = PACE,
): CallHandle {
  const script = callScript(ctx);
  const statement = script.find((l) => l.speaker === "customer")?.text ?? "";
  let timer: ReturnType<typeof setTimeout> | undefined;
  let muted = false;
  let waitingForCaller: (() => void) | undefined;
  let over = false;

  const later = (ms: number, fn: () => void) => {
    timer = setTimeout(fn, ms);
  };

  const finish = (completed: boolean) => {
    if (over) return;
    over = true;
    if (timer) clearTimeout(timer);
    handlers.onSpeaking(null);
    handlers.onEnd({ completed, statement });
  };

  const speak = (index: number) => {
    if (over) return;
    const line = script[index];
    if (!line) {
      finish(true);
      return;
    }
    // A muted caller can't be heard, so the call waits for them.
    if (line.speaker === "customer" && muted) {
      handlers.onSpeaking(null);
      waitingForCaller = () => speak(index);
      return;
    }
    const words = line.text.split(" ");
    const id = `v${index}`;
    handlers.onSpeaking(line.speaker);
    const say = (count: number) => {
      const final = count >= words.length;
      handlers.onLine({
        id,
        speaker: line.speaker,
        text: words.slice(0, count).join(" "),
        final,
      });
      if (!final) {
        later(pace.wordMs, () => say(count + 1));
        return;
      }
      handlers.onSpeaking(null);
      later(pace.gapMs, () => speak(index + 1));
    };
    say(1);
  };

  later(pace.connectMs, () => {
    handlers.onConnected?.();
    speak(0);
  });

  return {
    hangUp: () => finish(false),
    setMuted: (next) => {
      muted = next;
      if (!muted && waitingForCaller) {
        const resume = waitingForCaller;
        waitingForCaller = undefined;
        resume();
      }
    },
  };
}
