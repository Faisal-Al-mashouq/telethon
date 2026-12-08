import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PhoneFrame, riyadhTime } from "./PhoneFrame";

function parts(container: HTMLElement) {
  const q = (name: string) =>
    container.querySelector<HTMLElement>(`[data-${name}]`);
  return {
    frame: q("phone-frame"),
    device: q("phone-device"),
    screen: q("phone-screen"),
    status: q("phone-status"),
    island: q("phone-island"),
    home: q("phone-home"),
  };
}

describe("PhoneFrame", () => {
  it("renders its content once, whichever variant", () => {
    render(
      <PhoneFrame>
        <p>chat</p>
      </PhoneFrame>,
    );
    expect(screen.getAllByText("chat")).toHaveLength(1);
  });

  it("is no frame at all below md: every wrapper is display: contents, the device parts hidden", () => {
    const { container } = render(
      <PhoneFrame caption="Customer's phone">
        <p>chat</p>
      </PhoneFrame>,
    );
    const p = parts(container);
    for (const wrapper of [p.frame, p.device, p.screen])
      expect(wrapper?.className).toMatch(/(^| )contents( |$)/);
    for (const part of [p.status, p.island, p.home]) {
      expect(part).toHaveClass("hidden", "md:flex");
      expect(part).toHaveAttribute("aria-hidden");
    }
    expect(screen.getByText("Customer's phone")).toHaveClass(
      "hidden",
      "md:block",
    );
    // From md the device takes the phone's proportions and the screen pads by the safe areas.
    expect(p.device).toHaveClass("md:aspect-[414/892]");
    expect(p.screen).toHaveClass("md:pt-[var(--safe-top)]");
  });

  it("always draws the device on the stage", () => {
    const { container } = render(
      <PhoneFrame frameFrom="always" className="[--phone-h:776px]">
        <p>chat</p>
      </PhoneFrame>,
    );
    const p = parts(container);
    expect(p.frame).toHaveAttribute("data-phone-frame", "always");
    expect(p.frame).toHaveClass("[--phone-h:776px]");
    expect(p.device).toHaveClass("h-[var(--phone-h,100%)]");
    expect(p.frame?.className).not.toMatch(/(^| )contents( |$)/);
    expect(p.device).toHaveClass("aspect-[414/892]");
    for (const part of [p.status, p.island, p.home])
      expect(part?.className).not.toMatch(/(^| )hidden( |$)/);
  });

  it("shows the time in Riyadh with Western digits", () => {
    // 2026-12-08 09:05 UTC is 12:05 in Riyadh (UTC+3, no daylight saving).
    expect(riyadhTime(Date.UTC(2026, 11, 8, 9, 5))).toBe("12:05");
    expect(riyadhTime(Date.UTC(2026, 11, 8, 21, 0))).toBe("00:00");
  });
});
