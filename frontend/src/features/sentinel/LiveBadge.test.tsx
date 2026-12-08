import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { LiveBadge } from "./LiveBadge";

describe("LiveBadge", () => {
  it("shows the live event rate", () => {
    renderIn(
      "en",
      <LiveBadge connection="live" eventsPerSecond={21} subscribers={12000} />,
    );
    expect(screen.getByText("Live · 21.0 events/s")).toBeInTheDocument();
    expect(screen.getByText("12,000 pilot lines watched")).toBeInTheDocument();
  });

  it("says the events are a synthetic replay", () => {
    renderIn("en", <LiveBadge connection="live" eventsPerSecond={21} />);
    expect(screen.getByText("Synthetic replay")).toHaveAttribute(
      "title",
      "Synthetic service events replayed through the real detection code",
    );
  });

  it("names the pilot lines and the replay in Arabic", () => {
    renderIn(
      "ar",
      <LiveBadge connection="live" eventsPerSecond={21} subscribers={12000} />,
    );
    expect(
      screen.getByText("12,000 خط ضمن التجربة تحت المراقبة"),
    ).toBeInTheDocument();
    expect(screen.getByText("إعادة تشغيل اصطناعية")).toBeInTheDocument();
  });

  it("keeps the rate at one decimal so the badge doesn't change width", () => {
    renderIn(
      "ar",
      <LiveBadge
        connection="live"
        eventsPerSecond={14.37}
        subscribers={12000}
      />,
    );
    expect(screen.getByText("مباشر · 14.4 حدث/ث")).toBeInTheDocument();
  });

  it("says it is reconnecting, in Arabic", () => {
    renderIn("ar", <LiveBadge connection="reconnecting" />);
    expect(screen.getByText("نعيد الاتصال…")).toBeInTheDocument();
  });

  it("says it is connecting before the first snapshot", () => {
    renderIn("en", <LiveBadge connection="connecting" />);
    expect(screen.getByText("Connecting…")).toBeInTheDocument();
  });

  it("shows nothing in local mode", () => {
    const { container } = renderIn("en", <LiveBadge connection="disabled" />);
    expect(container).toBeEmptyDOMElement();
  });
});
