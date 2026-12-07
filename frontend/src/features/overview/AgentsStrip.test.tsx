import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { AgentsStrip } from "./AgentsStrip";
import type { AgentStats } from "./select";

const stats: AgentStats = {
  l0: { handedOver: 9, containment: 0.72 },
  l1: { verdicts: 9, avgConfidence: 0.86, accuracy: 0.91 },
};

describe("AgentsStrip", () => {
  it("shows L0 and L1 online with what each did today", () => {
    renderIn("en", <AgentsStrip stats={stats} />);
    const region = screen.getByRole("region", { name: "AI agents" });
    expect(within(region).getAllByText("Online")).toHaveLength(2);
    expect(region).toHaveTextContent("9 cases handed to L1 in the last 24 h");
    expect(region).toHaveTextContent("Resolves 72% without a person");
    expect(region).toHaveTextContent("9 verdicts in the last 24 h");
    expect(region).toHaveTextContent("Reviewers keep 91% of its verdicts");
  });

  it("tags L1's average confidence as AI", () => {
    renderIn("en", <AgentsStrip stats={stats} />);
    expect(
      screen.getByRole("img", { name: "Written by AI, 86% confidence" }),
    ).toBeInTheDocument();
  });

  it("leaves the average out when L1 decided nothing", () => {
    renderIn(
      "en",
      <AgentsStrip
        stats={{
          ...stats,
          l1: { ...stats.l1, verdicts: 0, avgConfidence: undefined },
        }}
      />,
    );
    expect(screen.queryByText("Average confidence")).not.toBeInTheDocument();
  });

  it("links to the agents page", () => {
    renderIn("en", <AgentsStrip stats={stats} />);
    expect(
      screen.getByRole("link", { name: /Knowledge, settings and tools/ }),
    ).toHaveAttribute("href", "/en/agents");
  });

  it("speaks Arabic", () => {
    renderIn("ar", <AgentsStrip stats={stats} />);
    expect(screen.getAllByText("متصل")).toHaveLength(2);
    expect(screen.getByRole("link", { name: /المعرفة/ })).toHaveAttribute(
      "href",
      "/ar/agents",
    );
  });
});
