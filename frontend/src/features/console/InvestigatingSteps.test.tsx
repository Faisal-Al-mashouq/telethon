import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { createInitialData, triggerScenario } from "@/data/engine";
import { renderIn } from "@/test/render";
import { InvestigatingSteps } from "./InvestigatingSteps";
import type { L1Run } from "./l1Run";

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
    expect(screen.getByText("2 of 6 steps done")).toBeInTheDocument();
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

  describe("with L1's run from the backend", () => {
    const d = triggerScenario(createInitialData(T0), 5, T0);
    const c = Object.values(d.cases).find((x) => x.openedAt === T0)!;
    const run: L1Run = {
      caseId: c.id,
      scenarioId: 5,
      mode: "rigged",
      status: "running",
      calls: [
        {
          id: "call-1",
          tool: "orders.read",
          args: { order: c.orderId },
          ref: c.orderId,
          finding: "Nova 5G Unlimited eSIM: ACTIVATION_PENDING",
          signal: true,
          atMs: 750,
        },
        {
          id: "call-2",
          tool: "logfire.query_traces",
          args: { order: c.orderId },
          ref: "trace:4f9c2e7a1b0d8e63",
          finding: "6 spans, 1 failing: smdp.authenticate_client on nova-smdp",
          signal: true,
          atMs: 2250,
        },
        {
          id: "call-3",
          tool: "logfire.query_logs",
          args: { service: "nova-smdp", window: 60, limit: 5 },
          ref: "log:4f9c2e7a:2",
          finding: "1 error in 60 min: ES9+ AuthenticateClient failed: 8.2.6",
          signal: true,
          atMs: 3750,
        },
      ],
    };

    it("shows each tool call L1 made, what it found and when", () => {
      renderIn(
        "en",
        <InvestigatingSteps
          kase={c}
          now={c.investigationStartedAt + 3000}
          run={run}
        />,
      );
      const rows = screen.getAllByRole("listitem");
      // Two calls the engine's clock has reached, then L1 working on the next.
      expect(rows).toHaveLength(3);
      expect(rows[0]).toHaveAttribute("data-state", "done");
      expect(rows[0]).toHaveTextContent("orders.read");
      expect(rows[1]).toHaveTextContent("logfire.query_traces");
      expect(rows[1]).toHaveTextContent(
        "smdp.authenticate_client on nova-smdp",
      );
      expect(rows[1]).toHaveTextContent("+2.3s");
      expect(rows[2]).toHaveAttribute("data-state", "running");
      expect(rows[2]).toHaveTextContent("Choosing the next check");
      expect(screen.getByText("Checks run: 2")).toBeInTheDocument();
      expect(screen.queryByText("logfire.query_logs")).not.toBeInTheDocument();
    });

    it("shows a tool's arguments, not its raw JSON", () => {
      renderIn(
        "en",
        <InvestigatingSteps
          kase={c}
          now={c.investigationStartedAt + 5000}
          run={run}
        />,
      );
      expect(
        screen.getByText("service=nova-smdp window=60 limit=5"),
      ).toBeInTheDocument();
    });

    it("names the model when a live model is investigating", () => {
      renderIn(
        "en",
        <InvestigatingSteps
          kase={c}
          now={c.investigationStartedAt + 3000}
          run={{ ...run, mode: "model", model: "openai/gpt-oss-120b" }}
        />,
      );
      expect(
        screen.getByText("Live model: openai/gpt-oss-120b"),
      ).toBeInTheDocument();
    });

    it("starts with L1 working on its first check", () => {
      renderIn(
        "en",
        <InvestigatingSteps
          kase={c}
          now={c.investigationStartedAt + 500}
          run={run}
        />,
      );
      const rows = screen.getAllByRole("listitem");
      expect(rows).toHaveLength(1);
      expect(rows[0]).toHaveAttribute("data-state", "running");
      expect(screen.getByText("Checks run: 0")).toBeInTheDocument();
    });
  });
});
