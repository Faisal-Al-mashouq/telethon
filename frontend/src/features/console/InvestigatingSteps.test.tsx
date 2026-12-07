import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { createInitialData, triggerScenario } from "@/data/engine";
import { renderIn } from "@/test/render";
import { InvestigatingSteps } from "./InvestigatingSteps";

const T0 = new Date(2026, 11, 7, 11, 0).getTime();

describe("InvestigatingSteps", () => {
  it("shows L1's steps as they complete", () => {
    const d = triggerScenario(createInitialData(T0), 5, T0);
    const c = Object.values(d.cases).find((x) => x.openedAt === T0)!;
    renderIn(
      "en",
      <InvestigatingSteps kase={c} now={c.investigationStartedAt + 4000} />,
    );
    expect(
      screen.getByRole("heading", { name: "L1 is investigating" }),
    ).toBeInTheDocument();
    expect(screen.getByText("2 of 5 steps done")).toBeInTheDocument();
    const steps = screen.getAllByRole("listitem");
    expect(steps[0]).toHaveAttribute("data-state", "done");
    expect(steps[2]).toHaveAttribute("data-state", "running");
    expect(steps[4]).toHaveAttribute("data-state", "waiting");
  });

  it("moves the running highlight without animating a paint property", () => {
    const d = triggerScenario(createInitialData(T0), 5, T0);
    const c = Object.values(d.cases).find((x) => x.openedAt === T0)!;
    renderIn(
      "en",
      <InvestigatingSteps kase={c} now={c.investigationStartedAt + 4000} />,
    );
    // The tick already marks a step finishing; the row background just moves.
    for (const step of screen.getAllByRole("listitem")) {
      expect(step.className).not.toMatch(/transition-colors/);
    }
  });

  it("ticks a step over as it finishes, not the ones already done on arrival", () => {
    const d = triggerScenario(createInitialData(T0), 5, T0);
    const c = Object.values(d.cases).find((x) => x.openedAt === T0)!;
    const icon = (i: number) =>
      screen.getAllByRole("listitem")[i].firstElementChild;
    const { rerender } = renderIn(
      "en",
      <InvestigatingSteps kase={c} now={c.investigationStartedAt + 4000} />,
    );
    expect(icon(0)).not.toHaveClass("animate-tick");
    rerender(
      <InvestigatingSteps kase={c} now={c.investigationStartedAt + 60_000} />,
    );
    expect(icon(0)).not.toHaveClass("animate-tick");
    expect(icon(2)).toHaveClass("animate-tick");
  });
});
