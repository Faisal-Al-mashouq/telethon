import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderIn } from "@/test/render";
import { CallView } from "./CallView";
import { callScript, type CallContext } from "./voice";

const pace = { connectMs: 100, wordMs: 1, gapMs: 10 };
const report: CallContext = {
  locale: "en",
  mode: "report",
  orderLabel: "5G unlimited eSIM",
};

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const advance = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

describe("CallView", () => {
  it("connects, then shows the live transcript line by line", () => {
    renderIn(
      "en",
      <CallView
        context={report}
        pace={pace}
        onEnd={vi.fn()}
        onBack={vi.fn()}
      />,
    );
    expect(screen.getByText("Connecting…")).toBeInTheDocument();
    advance(100);
    advance(500);
    const log = screen.getByRole("log", { name: "Live transcript" });
    expect(log).toHaveTextContent("Hello, you've reached Soob.");
    expect(log).toHaveTextContent("my eSIM won't activate");
    expect(screen.getByRole("timer")).toBeInTheDocument();
  });

  it("rings the agent while it speaks by fading a layer, not animating a shadow", () => {
    renderIn(
      "en",
      <CallView
        context={report}
        pace={pace}
        onEnd={vi.fn()}
        onBack={vi.fn()}
      />,
    );
    advance(100);
    const ring = document.querySelector("[data-speaking-ring]");
    expect(ring).toHaveClass("transition-opacity");
    expect(document.querySelector(".transition-shadow")).toBeNull();
  });

  it("runs the call in Arabic for an Arabic UI", () => {
    renderIn(
      "ar",
      <CallView
        context={{ ...report, locale: "ar" }}
        pace={pace}
        onEnd={vi.fn()}
        onBack={vi.fn()}
      />,
    );
    advance(400);
    expect(screen.getByRole("log", { name: "النص المباشر" })).toHaveTextContent(
      "أهلًا بك في صوب",
    );
  });

  it("mutes and unmutes the caller", () => {
    renderIn(
      "en",
      <CallView
        context={report}
        pace={pace}
        onEnd={vi.fn()}
        onBack={vi.fn()}
      />,
    );
    const mute = screen.getByRole("button", { name: "Mute" });
    fireEvent.click(mute);
    expect(mute).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("You're muted")).toBeInTheDocument();
  });

  it("ends the call on request", () => {
    const onEnd = vi.fn();
    renderIn(
      "en",
      <CallView context={report} pace={pace} onEnd={onEnd} onBack={vi.fn()} />,
    );
    advance(150);
    fireEvent.click(screen.getByRole("button", { name: "End call" }));
    expect(onEnd).toHaveBeenCalledWith({
      completed: false,
      statement: callScript(report)[1].text,
    });
  });

  it("reports a finished call and offers the way back to the chat", () => {
    const onEnd = vi.fn();
    const onBack = vi.fn();
    renderIn(
      "en",
      <CallView context={report} pace={pace} onEnd={onEnd} onBack={onBack} />,
    );
    advance(10_000);
    expect(onEnd).toHaveBeenCalledWith(
      expect.objectContaining({ completed: true }),
    );
    expect(screen.getByText("Call ended")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Back to chat" }));
    expect(onBack).toHaveBeenCalled();
  });
});
