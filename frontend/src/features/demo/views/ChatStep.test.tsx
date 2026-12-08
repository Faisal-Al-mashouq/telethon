import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { ChatStep } from "./ChatStep";
import { L0_TICKS_AT } from "./StagePhoneChat";

const ticks = (container: HTMLElement) =>
  [...container.querySelectorAll("[data-done]")].map(
    (li) => li.getAttribute("data-done") === "true",
  );

describe("ChatStep", () => {
  it("ticks off what L0 did as it happens in Hana's chat", () => {
    const { container, rerender } = renderIn("en", <ChatStep reveal={0} />);
    expect(ticks(container)).toEqual([false, false, false, false]);
    rerender(<ChatStep reveal={L0_TICKS_AT.verified} />);
    expect(ticks(container)).toEqual([true, true, false, false]);
    rerender(<ChatStep reveal={Infinity} />);
    expect(ticks(container)).toEqual([true, true, true, true]);
    expect(
      screen.getByText("Found the order from her description, no order number"),
    ).toBeInTheDocument();
  });

  it("shows her chat on a captioned phone, in Arabic on an English stage", () => {
    const { container } = renderIn("en", <ChatStep reveal={Infinity} />);
    expect(screen.getByText("Customer's phone")).toBeInTheDocument();
    expect(container.querySelector("[data-phone-frame]")).toHaveAttribute(
      "data-phone-frame",
      "always",
    );
    expect(container.querySelector("[data-stage-chat]")).toHaveAttribute(
      "lang",
      "ar",
    );
  });

  it("reads in Arabic", () => {
    renderIn("ar", <ChatStep reveal={Infinity} />);
    expect(screen.getByText("ما فعله L0")).toBeInTheDocument();
    expect(screen.getByText("جوال العميل")).toBeInTheDocument();
  });
});
