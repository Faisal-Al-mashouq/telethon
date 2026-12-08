import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { stagedSentinel } from "../stagedSentinel";
import { DetectStep } from "./DetectStep";

const incident = stagedSentinel({ injectedAt: 0 }, 1000).incident!;

describe("DetectStep", () => {
  it("shows the 312 customers, the failing group and its rate against the rest", () => {
    const { container } = renderIn(
      "en",
      <DetectStep incident={incident} reveal={Infinity} motion />,
    );
    expect(screen.getByText("312")).toBeInTheDocument();
    expect(screen.getByText("18.0%")).toBeInTheDocument();
    expect(screen.getByText("2.0%")).toBeInTheDocument();
    expect(screen.getByText("n = 1,733")).toBeInTheDocument();
    expect(container.querySelector("[data-cohort]")).toHaveTextContent(
      "Galaxy A56 5G · A566BXXS6CZK2 · SM-DP+ pool B",
    );
    expect(
      screen.getByRole("img", { name: "312 customers affected" }),
    ).toBeInTheDocument();
  });

  it("says how fast it was found and links Nova's change five minutes before", () => {
    renderIn("en", <DetectStep incident={incident} reveal={Infinity} motion />);
    expect(
      screen.getByText("Flagged in ≤ 1 s, before any call"),
    ).toBeInTheDocument();
    // Shown whole, wrapping if it must: never cut off mid-template.
    expect(
      screen.getByText(/Nova Mobile changed SM-DP\+ profile template/),
    ).not.toHaveClass("truncate");
    expect(screen.getByText("5m before the first failure")).toBeInTheDocument();
  });

  it("places the fault: cell normal, phone group high, line normal, so Nova owns it", () => {
    const { container } = renderIn(
      "en",
      <DetectStep incident={incident} reveal={Infinity} motion />,
    );
    const side = container.querySelector('[data-region="side"]') as HTMLElement;
    expect(within(side).getByText("Phone group")).toBeInTheDocument();
    expect(
      [...side.querySelectorAll("[data-signal]")].map((s) =>
        s.getAttribute("data-signal"),
      ),
    ).toEqual(["normal", "high", "normal"]);
    expect(within(side).getByText("Nova Mobile")).toBeInTheDocument();
  });

  it("reads in Arabic, with the numbers in Western digits", () => {
    renderIn("ar", <DetectStep incident={incident} reveal={Infinity} motion />);
    expect(screen.getByText("العملاء المتأثرون")).toBeInTheDocument();
    expect(screen.getAllByText("نوفا موبايل").length).toBeGreaterThan(0);
    expect(screen.getByText("312")).toBeInTheDocument();
  });

  it("waits quietly for the incident to arrive", () => {
    renderIn("en", <DetectStep incident={undefined} reveal={0} motion />);
    expect(screen.getByText("0")).toBeInTheDocument();
    expect(screen.queryByText(/Flagged in/)).not.toBeInTheDocument();
  });
});
