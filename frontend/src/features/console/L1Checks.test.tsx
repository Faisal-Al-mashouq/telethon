import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { L1Checks } from "./L1Checks";
import type { L1Run } from "./l1Run";

const run: L1Run = {
  caseId: "CR-1",
  scenarioId: 5,
  mode: "rigged",
  status: "done",
  calls: [
    {
      id: "call-1",
      tool: "logfire.query_traces",
      args: { order: "ORD-77812" },
      ref: "trace:4f9c2e7a1b0d8e63",
      finding: "6 spans, 1 failing: smdp.authenticate_client on nova-smdp",
      signal: true,
      atMs: 750,
    },
    {
      id: "call-2",
      tool: "deploys.recent",
      args: { service: "soob-esim", hours: 24 },
      ref: "deploys:none",
      finding: "No soob-esim deploys in 24 h",
      signal: false,
      atMs: 2250,
    },
  ],
  verdict: {
    owner: "aggregator",
    aggregatorId: "nova",
    confidence: 0.92,
    summary: "Nova's SM-DP+ server is rejecting eSIM profile downloads",
    evidence: ["trace:4f9c2e7a1b0d8e63"],
    gated: false,
    matchesCase: true,
  },
};

describe("L1Checks", () => {
  it("lists every check L1 ran and marks the ones the verdict cites", () => {
    renderIn("en", <L1Checks run={run} />);
    expect(screen.getByText("How L1 got here")).toBeInTheDocument();
    expect(screen.getByText("Checks run: 2")).toBeInTheDocument();
    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByText("Cited")).toBeInTheDocument();
    expect(within(rows[1]).queryByText("Cited")).not.toBeInTheDocument();
    expect(rows[1]).toHaveTextContent("No soob-esim deploys in 24 h");
  });

  it("is collapsed until the reviewer opens it", () => {
    const { container } = renderIn("en", <L1Checks run={run} />);
    expect(container.querySelector("details")).not.toHaveAttribute("open");
  });

  it("says so when a live run disagrees with the case's verdict", () => {
    renderIn(
      "en",
      <L1Checks
        run={{
          ...run,
          mode: "model",
          model: "openai/gpt-oss-120b",
          verdict: {
            ...run.verdict!,
            owner: "unknown",
            confidence: 0.4,
            gated: true,
            matchesCase: false,
          },
        }}
      />,
    );
    expect(
      screen.getByText(
        "This run's own verdict differs: no owner named, 40% sure. You decide.",
      ),
    ).toBeInTheDocument();
  });

  it("shows nothing before the run has a verdict", () => {
    const { container } = renderIn(
      "en",
      <L1Checks run={{ ...run, status: "running", verdict: undefined }} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
