import { describe, expect, it } from "vitest";
import * as engine from "@/data/engine";
import { chatCustomer } from "@/data/fixtures";
import { caseUpdates, chatCase, customerOrders, threadItems } from "./select";

const T0 = 1_700_000_000_000;
const MIN = 60_000;

function escalated() {
  let d = engine.createInitialData(T0);
  d = engine.chatAppend(
    d,
    [{ from: "customer", text: "My eSIM won't activate" }],
    T0 + 1000,
  );
  d = engine.escalateFromChat(
    d,
    {
      orderId: "ORD-77812",
      text: "My eSIM won't activate",
      locale: "en",
      channel: "chat",
    },
    T0 + 2000,
  );
  return engine.chatAppend(
    d,
    [{ from: "l0", textKey: "l0.escalatedEn", widget: "tracker" }],
    T0 + 2000,
  );
}

describe("customerOrders", () => {
  it("lists the chat customer's orders, newest first", () => {
    const orders = customerOrders(engine.createInitialData(T0));
    expect(orders.map((o) => o.id)).toEqual([
      "ORD-77812",
      "ORD-77544",
      "ORD-76102",
    ]);
    expect(orders.every((o) => o.customerId === chatCustomer.id)).toBe(true);
  });
});

describe("chatCase", () => {
  it("is empty before escalation and the new case after", () => {
    expect(chatCase(engine.createInitialData(T0))).toBeUndefined();
    const c = chatCase(escalated());
    expect(c?.orderId).toBe("ORD-77812");
    expect(c?.channel).toBe("chat");
  });
});

describe("caseUpdates and threadItems", () => {
  it("shows updates for this customer's case after the messages that came before them", () => {
    let d = escalated();
    const id = d.chat.caseId!;
    d = engine.approve(d, id, "layla", T0 + 10 * MIN);
    // Someone else's update must not leak into this chat.
    d = engine.triggerScenario(d, 1, T0 + 11 * MIN);

    const updates = caseUpdates(d);
    expect(updates).toHaveLength(1);
    expect(updates[0]).toMatchObject({ caseId: id, kind: "ack", locale: "en" });

    const items = threadItems(d);
    expect(items.map((i) => i.kind)).toEqual([
      "message",
      "message",
      "message",
      "update",
    ]);
  });

  it("has only the greeting in a fresh chat", () => {
    const items = threadItems(engine.createInitialData(T0));
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      kind: "message",
      message: { textKey: "l0.greeting" },
    });
  });
});
