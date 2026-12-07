import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { SlaTimer } from "./SlaTimer";

const NOW = 1_000_000_000_000;
const MIN = 60_000;

describe("SlaTimer", () => {
  it("counts down the time left with a risk level", () => {
    renderIn("en", <SlaTimer dueAt={NOW + 134 * MIN} now={NOW} />);
    expect(screen.getByText("2h 14m left")).toBeInTheDocument();
    expect(
      screen.getByText("2h 14m left").closest("[data-risk]"),
    ).toHaveAttribute("data-risk", "ok");
  });

  it("shows how far past the deadline a case is", () => {
    renderIn("en", <SlaTimer dueAt={NOW - 16 * MIN} now={NOW} />);
    expect(screen.getByText("16m over").closest("[data-risk]")).toHaveAttribute(
      "data-risk",
      "breached",
    );
  });

  it("freezes once the timer is stopped", () => {
    renderIn(
      "en",
      <SlaTimer
        dueAt={NOW + 60 * MIN}
        now={NOW}
        startedAt={NOW - 30 * MIN}
        stoppedAt={NOW - 10 * MIN}
      />,
    );
    expect(screen.getByText("Stopped after 20m")).toBeInTheDocument();
  });

  it("speaks Arabic units", () => {
    renderIn("ar", <SlaTimer dueAt={NOW + 14 * MIN} now={NOW} />);
    expect(screen.getByText("متبقٍّ 14د")).toBeInTheDocument();
  });

  it("marks the moment the clock stops while you watch", () => {
    const props = {
      dueAt: NOW + 60 * MIN,
      now: NOW,
      startedAt: NOW - 30 * MIN,
    };
    const { rerender } = renderIn("en", <SlaTimer {...props} />);
    rerender(<SlaTimer {...props} stoppedAt={NOW} />);
    expect(screen.getByText("Stopped after 30m")).toHaveClass("animate-flash");
  });

  it("shows an already stopped clock still", () => {
    renderIn(
      "en",
      <SlaTimer
        dueAt={NOW + 60 * MIN}
        now={NOW}
        startedAt={NOW - 30 * MIN}
        stoppedAt={NOW}
      />,
    );
    expect(screen.getByText("Stopped after 30m")).not.toHaveClass(
      "animate-flash",
    );
  });
});
