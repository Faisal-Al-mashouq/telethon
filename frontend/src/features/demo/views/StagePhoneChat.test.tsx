import { screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderIn } from "@/test/render";
import { CHAT_REPLAY_MS } from "../steps";
import {
  L0_TICKS_AT,
  MASKED_PHONE,
  SCRIPT,
  SCRIPT_END_MS,
  StagePhoneChat,
} from "./StagePhoneChat";

const log = () => screen.getByRole("log", { name: "المحادثة" });

describe("StagePhoneChat", () => {
  it("plays Hana's Arabic chat one beat at a time, ending inside the frame's reveal", () => {
    expect(SCRIPT_END_MS).toBeLessThan(CHAT_REPLAY_MS);
    renderIn("en", <StagePhoneChat reveal={0} />);
    expect(log()).toHaveTextContent("أهلًا، أنا مساعد صوب");
    expect(log()).not.toHaveTextContent("الشريحة الإلكترونية ما تنزل");
  });

  it("stays scrolled to the end while the last bubble and tracker grow in", () => {
    let grow: (() => void) | undefined;
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(cb: () => void) {
          grow = cb;
        }
        observe() {}
        disconnect() {}
      },
    );
    try {
      renderIn("en", <StagePhoneChat reveal={Infinity} />);
      const el = log();
      Object.defineProperty(el, "scrollHeight", {
        configurable: true,
        value: 900,
      });
      el.scrollTop = 0;
      grow?.();
      expect(el.scrollTop).toBe(900);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("is in Arabic and can't be clicked, whatever the stage's language", () => {
    const { container } = renderIn("en", <StagePhoneChat reveal={Infinity} />);
    const chat = container.querySelector("[data-stage-chat]");
    expect(chat).toHaveAttribute("lang", "ar");
    expect(chat).toHaveAttribute("dir", "rtl");
    expect(chat).toHaveAttribute("inert");
  });

  it("shows typing before L0 speaks and fills the code one box at a time", () => {
    const codeAt = SCRIPT[4].at;
    const { container, rerender } = renderIn(
      "en",
      <StagePhoneChat reveal={SCRIPT[2].at - 300} />,
    );
    expect(
      screen.getByRole("status", { name: "المساعد يكتب" }),
    ).toBeInTheDocument();
    rerender(<StagePhoneChat reveal={codeAt + 340} />);
    const boxes = () => container.querySelectorAll("[data-otp] > span");
    const filled = () =>
      [...boxes()].filter((b) => b.textContent === "•").length;
    expect(boxes()).toHaveLength(6);
    expect(filled()).toBe(3);
    // All six are in before her next line comes up.
    rerender(<StagePhoneChat reveal={SCRIPT[5].at - 1} />);
    expect(filled()).toBe(6);
  });

  it("finds the order from her words, by its plain name, and opens the case", () => {
    renderIn("en", <StagePhoneChat reveal={SCRIPT[7].at} />);
    expect(
      screen.getByRole("list", { name: "طلباتك الأخيرة" }),
    ).toHaveTextContent("نوفا 5G بلا حدود");
    renderIn("en", <StagePhoneChat reveal={SCRIPT_END_MS} />);
    expect(screen.getAllByText("حالتك").length).toBeGreaterThan(0);
  });

  it("never shows her full number, an order ID or a case ID", () => {
    renderIn("en", <StagePhoneChat reveal={Infinity} />);
    const text = log().textContent ?? "";
    expect(text).toContain(MASKED_PHONE);
    expect(text).not.toMatch(/552147731|ORD-|CR-/);
  });

  it("appends the updates Hana was sent and moves her tracker to fixed", () => {
    renderIn(
      "en",
      <StagePhoneChat
        reveal={Infinity}
        status="fixed"
        updates={[
          { id: "u1", kind: "ack", body: "وجدنا السبب", locale: "ar", at: 1 },
          {
            id: "u2",
            kind: "fixed",
            body: "تم الإصلاح: أصدرت نوفا",
            locale: "ar",
            at: 2,
          },
        ]}
      />,
    );
    expect(log()).toHaveTextContent("وجدنا السبب");
    expect(log()).toHaveTextContent("تم الإصلاح: أصدرت نوفا");
    const tracker = screen.getByRole("region", { name: "حالتك" });
    expect(within(tracker).getAllByText("تم الإصلاح").length).toBeGreaterThan(
      0,
    );
  });

  it("times the frame's ticks to the chat", () => {
    expect(L0_TICKS_AT.language).toBe(SCRIPT[1].at);
    expect(L0_TICKS_AT.case).toBe(SCRIPT_END_MS);
    expect(L0_TICKS_AT.verified).toBeLessThan(L0_TICKS_AT.order);
  });
});
