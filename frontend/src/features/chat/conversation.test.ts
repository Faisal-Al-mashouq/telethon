import { describe, expect, it } from "vitest";
import { initialChat } from "@/data/engine";
import { chatOrders } from "@/data/fixtures";
import type { ChatMessage, ChatSession } from "@/data/types";
import {
  detectLocale,
  formatPhone,
  isolate,
  l0Reply,
  normalizePhone,
  problemText,
  rankOrders,
} from "./conversation";

const ESIM = "ORD-77812";

function session(
  step: ChatSession["step"],
  ...messages: Omit<ChatMessage, "id" | "at">[]
): ChatSession {
  const base = initialChat();
  return {
    step,
    messages: [
      ...base.messages,
      ...messages.map((m, i) => ({ ...m, id: `t${i}`, at: i + 1 })),
    ],
  };
}

describe("normalizePhone", () => {
  it.each([
    ["552147731", "+966552147731"],
    ["0552147731", "+966552147731"],
    ["55 214 7731", "+966552147731"],
    ["+966 55 214 7731", "+966552147731"],
    ["966552147731", "+966552147731"],
  ])("accepts %s", (input, expected) => {
    expect(normalizePhone(input)).toBe(expected);
  });

  it.each(["", "12345", "452147731", "55214773", "5521477311", "55-abc-7731"])(
    "rejects %s",
    (input) => {
      expect(normalizePhone(input)).toBeNull();
    },
  );
});

describe("formatPhone", () => {
  it("groups a Saudi mobile number for reading", () => {
    expect(formatPhone("+966552147731")).toBe("+966 55 214 7731");
  });
});

describe("isolate", () => {
  it("wraps text in a first-strong isolate so a number keeps its order inside Arabic", () => {
    expect(isolate("+966")).toBe("\u2068+966\u2069");
  });

  it("keeps the value on one line, so a wrapped number can't be read out of order", () => {
    expect(isolate("+966 55 214 7731")).toBe(
      "\u2068+966\u00a055\u00a0214\u00a07731\u2069",
    );
  });
});

describe("detectLocale", () => {
  it("picks Arabic when the text is written in Arabic script", () => {
    expect(detectLocale("الشريحة ما تتفعل", "en")).toBe("ar");
  });
  it("picks English for Latin text, whatever the UI language", () => {
    expect(detectLocale("My eSIM won't activate", "ar")).toBe("en");
  });
  it("falls back to the UI language when there are no letters", () => {
    expect(detectLocale("123 ??", "ar")).toBe("ar");
  });
});

describe("rankOrders", () => {
  it("matches the eSIM order from an English description and says why", () => {
    const r = rankOrders(
      "My eSIM won't activate. The QR code scans, but then it fails.",
      chatOrders,
    );
    expect(r.best?.order.id).toBe(ESIM);
    expect(r.best?.matched).toEqual(["eSIM"]);
    expect(r.shown).toHaveLength(2);
    expect(r.shown[0].order.id).toBe(ESIM);
  });

  it("matches the eSIM order from an Arabic description despite the article", () => {
    const r = rankOrders("الشريحة الإلكترونية ما تتفعل", chatOrders);
    expect(r.best?.order.id).toBe(ESIM);
    expect(r.best?.matched).toEqual(["الشريحة", "الإلكترونية"]);
  });

  it("is unsure when nothing matches, and offers the two newest orders", () => {
    const r = rankOrders("Something is wrong with my account", chatOrders);
    expect(r.best).toBeUndefined();
    expect(r.shown.map((m) => m.order.id)).toEqual([ESIM, "ORD-77544"]);
  });

  it("is more confident the more of the customer's words point at the order", () => {
    const one = rankOrders("My eSIM won't activate", chatOrders);
    const two = rankOrders("الشريحة الإلكترونية ما تتفعل", chatOrders);
    const none = rankOrders("Something is wrong", chatOrders);
    expect(one.confidence).toBeGreaterThanOrEqual(0.8);
    expect(two.confidence).toBeGreaterThan(one.confidence);
    expect(two.confidence).toBeLessThan(1);
    expect(none.confidence).toBeLessThan(0.6);
  });

  it("ignores filler words such as 'number' and currency", () => {
    const r = rankOrders("I paid 50 riyals SAR for my number", chatOrders);
    expect(r.best).toBeUndefined();
  });
});

describe("problemText", () => {
  it("is the customer's first message", () => {
    const s = session(
      "order",
      { from: "customer", text: "My eSIM won't activate" },
      { from: "customer", text: "+966 55 214 7731" },
    );
    expect(problemText(s)).toBe("My eSIM won't activate");
  });

  it("joins everything the customer said before L0 asked for their number", () => {
    const s = session(
      "order",
      { from: "customer", text: "How long does an eSIM take?" },
      { from: "l0", text: "A few minutes on Wi-Fi." },
      { from: "customer", text: "Mine failed with an error" },
      { from: "l0", text: "Sorry! Your number?", widget: "phone" },
      { from: "customer", text: "+966 55 214 7731" },
    );
    expect(problemText(s)).toBe(
      "How long does an eSIM take? Mine failed with an error",
    );
  });
});

describe("l0Reply", () => {
  it("does nothing while L0 spoke last", () => {
    expect(l0Reply(initialChat(), chatOrders, "en")).toBeNull();
  });

  it("asks for the phone number after the customer describes the problem", () => {
    const turn = l0Reply(
      session("describe", { from: "customer", text: "My eSIM won't activate" }),
      chatOrders,
      "en",
    );
    expect(turn).toEqual({
      messages: [{ from: "l0", textKey: "l0.askPhone", widget: "phone" }],
      step: "phone",
    });
  });

  it("sends the code to the number the customer gave", () => {
    const turn = l0Reply(
      session(
        "phone",
        { from: "customer", text: "My eSIM won't activate" },
        { from: "customer", text: "+966 55 214 7731" },
      ),
      chatOrders,
      "en",
    );
    expect(turn?.messages).toEqual([
      {
        from: "l0",
        textKey: "l0.codeSent",
        vars: { phone: "+966 55 214 7731" },
        widget: "code",
      },
    ]);
    expect(turn?.step).toBe("code");
  });

  it("finds the matching order once the code is entered", () => {
    const turn = l0Reply(
      session(
        "code",
        { from: "customer", text: "My eSIM won't activate" },
        { from: "customer", text: "+966 55 214 7731" },
        { from: "customer", textKey: "customer.codeEntered" },
      ),
      chatOrders,
      "en",
    );
    expect(turn?.searching).toBe(true);
    expect(turn?.messages.map((m) => m.textKey)).toEqual([
      "l0.verified",
      "l0.foundOne",
    ]);
    expect(turn?.messages[1].widget).toBe("orders");
    expect(turn?.step).toBe("order");
  });

  it("asks the customer to choose when it isn't sure", () => {
    const turn = l0Reply(
      session(
        "code",
        { from: "customer", text: "Something is wrong" },
        { from: "customer", textKey: "customer.codeEntered" },
      ),
      chatOrders,
      "en",
    );
    expect(turn?.messages[1].textKey).toBe("l0.notSure");
  });

  it("escalates the chosen order in the language the customer wrote in", () => {
    const turn = l0Reply(
      session(
        "order",
        { from: "customer", text: "My eSIM won't activate" },
        { from: "customer", textKey: "customer.codeEntered" },
        {
          from: "customer",
          text: "5G unlimited eSIM",
          vars: { orderId: ESIM },
        },
      ),
      chatOrders,
      "ar",
    );
    expect(turn?.escalate).toEqual({
      orderId: ESIM,
      text: "My eSIM won't activate",
      locale: "en",
    });
    expect(turn?.messages).toEqual([
      { from: "l0", textKey: "l0.escalatedEn", widget: "tracker" },
    ]);
  });

  it("acknowledges follow-up messages after escalation", () => {
    const turn = l0Reply(
      session("escalated", { from: "customer", text: "Any news?" }),
      chatOrders,
      "en",
    );
    expect(turn?.messages).toEqual([{ from: "l0", textKey: "l0.noted" }]);
  });
});
