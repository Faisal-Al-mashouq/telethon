import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { stagedRelay } from "../stagedRelay";
import { CHECK_BEAT_MS, L1_CHECKS } from "../steps";
import { InvestigateStep, callsShown } from "./InvestigateStep";

const done = stagedRelay({ preparedAt: 0, spawnedAt: 20_000 }, 30_000);

describe("callsShown", () => {
  it("puts one check up per beat, the first at once, all once settled", () => {
    expect(callsShown(0, 7)).toBe(1);
    expect(callsShown(CHECK_BEAT_MS, 7)).toBe(2);
    expect(callsShown(100 * CHECK_BEAT_MS, 7)).toBe(7);
    expect(callsShown(Infinity, 7)).toBe(7);
    expect(callsShown(0, 0)).toBe(0);
  });
});

describe("InvestigateStep", () => {
  it("ticks L1's checks in, then shows the verdict and the partner comparison", () => {
    const { container, rerender } = renderIn(
      "en",
      <InvestigateStep relay={done} reveal={0} />,
    );
    expect(container.querySelectorAll("[data-calls] li")).toHaveLength(1);
    expect(container.querySelector("[data-verdict]")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    // All seven checks and the verdict are up 4.2 s in: the frame never drags.
    rerender(
      <InvestigateStep relay={done} reveal={L1_CHECKS * CHECK_BEAT_MS} />,
    );
    expect(container.querySelector("[data-verdict]")).toHaveAttribute(
      "aria-hidden",
      "false",
    );
    rerender(<InvestigateStep relay={done} reveal={Infinity} />);
    expect(container.querySelectorAll("[data-calls] li")).toHaveLength(
      L1_CHECKS,
    );
    // Each check reads "check → one-line result"; no tool names, args or vendor names on stage.
    expect(screen.getByText("Order")).toBeInTheDocument();
    expect(screen.getByText("Paid; profile not released")).toBeInTheDocument();
    expect(screen.getByText("Partner status")).toBeInTheDocument();
    expect(container.querySelector("[data-calls]")).not.toHaveTextContent(
      /logfire|order=|Soob/,
    );
    expect(container.querySelector("[data-verdict]")).toHaveAttribute(
      "aria-hidden",
      "false",
    );
    expect(screen.getByText("92%")).toBeInTheDocument();
    expect(screen.getByText("0 of 23")).toBeInTheDocument();
    expect(screen.getByText("27 of 28")).toBeInTheDocument();
    expect(screen.getByText("34 of 35")).toBeInTheDocument();
  });

  it("counts the customers grouped with Hana's case", () => {
    renderIn("en", <InvestigateStep relay={done} reveal={Infinity} />);
    expect(screen.getByText("21")).toBeInTheDocument();
    expect(
      screen.getByText(/customers with the same fault/),
    ).toBeInTheDocument();
  });

  it("holds the verdict back while L1 is still running", () => {
    const running = stagedRelay({ preparedAt: 0 }, 1000);
    const { container } = renderIn(
      "en",
      <InvestigateStep relay={running} reveal={Infinity} />,
    );
    expect(container.querySelector("[data-verdict]")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
  });

  it("reads in Arabic, checks and results included", () => {
    const { container } = renderIn(
      "ar",
      <InvestigateStep relay={done} reveal={Infinity} />,
    );
    expect(screen.getByText("فحوصات L1")).toBeInTheDocument();
    expect(screen.getByText("0 من 23")).toBeInTheDocument();
    expect(screen.getByText("حالة الشريك")).toBeInTheDocument();
    expect(screen.getByText("نوفا وحدها تستطيع إصداره")).toBeInTheDocument();
    expect(container.querySelector("[data-calls]")).not.toHaveTextContent(
      /[A-Za-z]{4,}/,
    );
  });
});
