import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import {
  backgroundTicker,
  esimAwaitingSnapshot,
  violationLine,
} from "@/test/sentinelFixture";
import { EventTicker } from "./EventTicker";

describe("EventTicker", () => {
  it("is a log the screen reader doesn't read out on every event", () => {
    renderIn("en", <EventTicker lines={backgroundTicker} />);
    const log = screen.getByRole("log", {
      name: "Service events, newest first",
    });
    expect(log).toHaveAttribute("aria-live", "off");
    expect(within(log).getAllByRole("listitem")).toHaveLength(4);
  });

  it("names each event and keeps hashes and labels left to right", () => {
    renderIn("ar", <EventTicker lines={esimAwaitingSnapshot.ticker} />);
    expect(screen.getByText("فشل تنزيل الشريحة")).toBeInTheDocument();
    const label = screen.getByText("Pixel 9a · A15-2412 · eSIM B");
    expect(label.tagName).toBe("BDI");
    expect(label).toHaveAttribute("dir", "ltr");
    expect(screen.getByText("0c7d19e2")).toHaveAttribute("dir", "ltr");
  });

  it("says a sent message went out to the customer, not that a customer got in touch", () => {
    const sent = { eventId: "n1", ts: 1, type: "notify.sent" };
    renderIn("en", <EventTicker lines={[sent]} />);
    expect(screen.getByText("Message sent to customer")).toBeInTheDocument();
  });

  it("marks a missed step", () => {
    renderIn("en", <EventTicker lines={[violationLine]} />);
    const item = screen.getByRole("listitem");
    expect(item).toHaveAttribute("data-mark", "violation");
    expect(within(item).getByText("Missed step")).toBeInTheDocument();
  });

  it("falls back to the raw type for an event it has no name for", () => {
    renderIn(
      "en",
      <EventTicker lines={[{ eventId: "x1", ts: 1, type: "mystery.thing" }]} />,
    );
    expect(screen.getByText("mystery.thing")).toBeInTheDocument();
  });

  it("lets only new arrivals rise in, never the first lines on screen", () => {
    const [newest, ...older] = backgroundTicker;
    const { rerender } = renderIn("en", <EventTicker lines={older} />);
    for (const item of screen.getAllByRole("listitem"))
      expect(item).not.toHaveClass("animate-enter");
    rerender(<EventTicker lines={backgroundTicker} />);
    const [first, second] = screen.getAllByRole("listitem");
    expect(first).toHaveTextContent(newest.subscriberId!.slice(0, 8));
    expect(first).toHaveClass("animate-enter");
    expect(second).not.toHaveClass("animate-enter");
  });

  it("says it is waiting before the first event", () => {
    renderIn("en", <EventTicker lines={[]} />);
    expect(
      screen.getByText("Waiting for the first events…"),
    ).toBeInTheDocument();
  });
});
