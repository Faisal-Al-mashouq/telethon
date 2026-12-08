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
    const list = within(log).getByRole("list");
    expect(within(list).getAllByRole("listitem")).toHaveLength(4);
  });

  it("names each event and keeps hashes and labels left to right", () => {
    renderIn("ar", <EventTicker lines={esimAwaitingSnapshot.ticker} />);
    expect(screen.getByText("فشل تنزيل الشريحة")).toBeInTheDocument();
    const label = screen.getByText("Galaxy A56 5G · A566BXXS6CZK2 · pool B");
    expect(label.tagName).toBe("BDI");
    expect(label).toHaveAttribute("dir", "ltr");
    expect(screen.getByText("0c7d19e2")).toHaveAttribute("dir", "ltr");
  });

  it("never anchors the page's scroll on its rows, so new events don't pull the page down", () => {
    renderIn("en", <EventTicker lines={backgroundTicker} />);
    const viewport = screen.getByRole("log").parentElement;
    expect(viewport).toHaveClass("[overflow-anchor:none]");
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

  it("doesn't fade in a whole batch of new rows at once", () => {
    const [a, b, c, ...older] = backgroundTicker;
    const { rerender } = renderIn("en", <EventTicker lines={older} />);
    rerender(<EventTicker lines={[a, b, c, ...older]} />);
    for (const item of screen.getAllByRole("listitem"))
      expect(item).not.toHaveClass("animate-enter");
  });

  it("turns the entrance off under reduced motion", () => {
    const { rerender } = renderIn(
      "en",
      <EventTicker lines={backgroundTicker.slice(1)} />,
    );
    rerender(<EventTicker lines={backgroundTicker} />);
    expect(screen.getAllByRole("listitem")[0]).toHaveClass(
      "animate-enter",
      "motion-reduce:animate-none",
    );
  });

  it("wraps a long device label instead of cutting off the eSIM profile", () => {
    const line = {
      eventId: "r1",
      ts: 1,
      type: "esim.download_failed",
      subscriberId: "0c7d19e2aa",
      label: "Redmi Note 15 Pro · HyperOS 3.0 · pool B",
    };
    renderIn("en", <EventTicker lines={[line]} />);
    const label = screen.getByText("Redmi Note 15 Pro · HyperOS 3.0 · pool B");
    expect(label).not.toHaveClass("truncate");
    expect(label).toHaveClass("line-clamp-2");
  });

  it("says it is waiting before the first event", () => {
    renderIn("en", <EventTicker lines={[]} />);
    expect(
      screen.getByText("Waiting for the first events…"),
    ).toBeInTheDocument();
  });
});
