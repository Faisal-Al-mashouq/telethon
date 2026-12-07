import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { chatOrders } from "@/data/fixtures";
import type { ChatMessage, CustomerNotification } from "@/data/types";
import { renderIn } from "@/test/render";
import { MessageBubble, TypingBubble, UpdateBubble } from "./MessageBubble";

const l0: ChatMessage = { id: "m1", at: 0, from: "l0", textKey: "l0.greeting" };

describe("MessageBubble", () => {
  it("speaks L0's lines in the UI language", () => {
    const { unmount } = renderIn("en", <MessageBubble message={l0} />);
    expect(screen.getByText(/Tell me what's wrong/)).toBeInTheDocument();
    unmount();
    renderIn("ar", <MessageBubble message={l0} />);
    expect(screen.getByText(/اكتب لي المشكلة/)).toBeInTheDocument();
  });

  it("fills in L0's variables", () => {
    renderIn(
      "en",
      <MessageBubble
        message={{
          ...l0,
          textKey: "l0.codeSent",
          vars: { phone: "+966 55 214 7731" },
        }}
      />,
    );
    expect(screen.getByText(/\+966 55 214 7731/)).toBeInTheDocument();
  });

  it("shows the customer's own words on their side, labelled for screen readers", () => {
    renderIn(
      "en",
      <MessageBubble
        message={{
          id: "m2",
          at: 0,
          from: "customer",
          text: "My eSIM won't activate",
        }}
      />,
    );
    const item = screen
      .getByText("My eSIM won't activate")
      .closest("[data-from]");
    expect(item).toHaveAttribute("data-from", "customer");
    expect(item).toHaveTextContent("You");
  });

  it("names the chosen order in plain words and never shows its ID", () => {
    renderIn(
      "ar",
      <MessageBubble
        orders={chatOrders}
        message={{
          id: "m3",
          at: 0,
          from: "customer",
          text: "5G unlimited eSIM",
          vars: { orderId: "ORD-77812" },
        }}
      />,
    );
    expect(screen.getByText("شريحة إلكترونية 5G بلا حدود")).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent("ORD-77812");
  });

  it("renders a widget under L0's line", () => {
    renderIn(
      "en",
      <MessageBubble message={l0}>
        <button type="button">Widget</button>
      </MessageBubble>,
    );
    expect(screen.getByRole("button", { name: "Widget" })).toBeInTheDocument();
  });
});

describe("TypingBubble", () => {
  it("keeps a widget out of the live log, so its controls aren't read out as news", () => {
    renderIn(
      "en",
      <MessageBubble message={l0}>
        <button type="button">Send code</button>
      </MessageBubble>,
    );
    expect(
      screen.getByRole("button", { name: "Send code" }).parentElement,
    ).toHaveAttribute("aria-live", "off");
  });

  it("wraps a long unbroken update inside the bubble", () => {
    renderIn(
      "en",
      <UpdateBubble
        update={{
          id: "n1",
          caseId: "CR-1",
          customerId: "c1",
          locale: "en",
          kind: "ack",
          body: "x".repeat(300),
          at: 0,
        }}
      />,
    );
    expect(screen.getByText("x".repeat(300)).parentElement).toHaveClass(
      "min-w-0",
      "max-w-full",
    );
  });

  it("tells screen readers the assistant is typing", () => {
    renderIn("en", <TypingBubble />);
    expect(
      screen.getByRole("status", { name: "The assistant is typing" }),
    ).toBeInTheDocument();
  });

  it("says it is looking up orders while it searches", () => {
    renderIn("en", <TypingBubble searching />);
    expect(screen.getByText("Looking up your orders…")).toBeInTheDocument();
  });
});

describe("UpdateBubble", () => {
  const update: CustomerNotification = {
    id: "n1",
    caseId: "CR-1",
    customerId: "c-chat",
    locale: "ar",
    kind: "fixed",
    body: "تم إصلاح المشكلة.",
    at: 0,
  };

  it("posts a case update in the language it was sent in", () => {
    renderIn("en", <UpdateBubble update={update} />);
    expect(screen.getByText("Case update")).toBeInTheDocument();
    const body = screen.getByText("تم إصلاح المشكلة.");
    expect(body).toHaveAttribute("lang", "ar");
    expect(body).toHaveAttribute("dir", "auto");
    expect(body.closest("[data-from]")).toHaveAttribute("data-from", "l0");
  });
});
