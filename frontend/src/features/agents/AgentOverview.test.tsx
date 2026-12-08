import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { agents } from "@/data/agents";
import { renderIn } from "@/test/render";
import { AgentOverview } from "./AgentOverview";
import type { AgentStats } from "./select";

const stats: AgentStats = {
  l0: { conversations: 4821, containment: 0.71, handoffs: 1398 },
  l1: { verdicts: 612, accuracy: 0.84, confidence: 0.78 },
};

const stat = (label: string) =>
  screen.getByText(label, { selector: "dt" }).parentElement!;

describe("AgentOverview", () => {
  it("names the agent, its model and that it's online when the backend calls a model", () => {
    renderIn(
      "en",
      <AgentOverview
        agent={agents.l1}
        stats={stats}
        model="openai/gpt-oss-120b"
      />,
    );
    expect(
      screen.getByRole("heading", { level: 2, name: "L1 investigator" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Online")).toBeInTheDocument();
    // The model the backend actually calls, not an invented product version.
    expect(
      screen.getByText("gpt-oss-120b · OpenAI-compatible API"),
    ).toBeInTheDocument();
    expect(screen.getByText(/proposes who owns the fault/)).toBeInTheDocument();
  });

  it("says L1 runs scripted and L0 rule-based when there is no model key, never Online", () => {
    const { unmount } = renderIn(
      "en",
      <AgentOverview agent={agents.l1} stats={stats} model={null} />,
    );
    expect(screen.getByText("Scripted (no model key)")).toBeInTheDocument();
    expect(screen.queryByText("Online")).not.toBeInTheDocument();
    expect(screen.queryByText(/gpt-oss-120b/)).not.toBeInTheDocument();
    unmount();
    renderIn(
      "en",
      <AgentOverview agent={agents.l0} stats={stats} model={null} />,
    );
    expect(screen.getByText("Rule-based (no model key)")).toBeInTheDocument();
    expect(screen.queryByText("Online")).not.toBeInTheDocument();
  });

  it("claims no status while it doesn't know yet", () => {
    renderIn("en", <AgentOverview agent={agents.l1} stats={stats} />);
    expect(screen.queryByText("Online")).not.toBeInTheDocument();
    expect(screen.queryByText(/no model key/)).not.toBeInTheDocument();
  });

  it("marks the 30-day figures as sample", () => {
    renderIn("en", <AgentOverview agent={agents.l0} stats={stats} />);
    const period = screen.getByText("Last 30 days").parentElement!;
    expect(period).toHaveTextContent("Sample · 30 days");
  });

  it("shows L1's verdicts, accuracy and AI-tagged confidence", () => {
    renderIn("en", <AgentOverview agent={agents.l1} stats={stats} />);
    expect(stat("Verdicts")).toHaveTextContent("612");
    expect(stat("Approved as written")).toHaveTextContent("84%");
    // The figure is the confidence, so the tag only marks it as AI and doesn't repeat it.
    expect(stat("Average confidence")).toHaveTextContent(/confidence78%AI$/);
    expect(
      within(stat("Average confidence")).getByRole("img", {
        name: "Written by AI",
      }),
    ).toBeInTheDocument();
  });

  it("shows L0's conversations and how many it solved alone", () => {
    renderIn("en", <AgentOverview agent={agents.l0} stats={stats} />);
    expect(stat("Conversations")).toHaveTextContent("4,821");
    expect(stat("Solved without a person")).toHaveTextContent("71%");
    expect(stat("Cases opened for L1")).toHaveTextContent("1,398");
  });

  it("shows a dash when there's no confidence yet", () => {
    renderIn(
      "en",
      <AgentOverview
        agent={agents.l1}
        stats={{ ...stats, l1: { ...stats.l1, confidence: undefined } }}
      />,
    );
    expect(stat("Average confidence")).toHaveTextContent("—");
  });

  it("speaks Arabic", () => {
    const { unmount } = renderIn(
      "ar",
      <AgentOverview
        agent={agents.l1}
        stats={stats}
        model="openai/gpt-oss-120b"
      />,
    );
    expect(
      screen.getByRole("heading", { level: 2, name: "المحقق L1" }),
    ).toBeInTheDocument();
    expect(screen.getByText("متصل")).toBeInTheDocument();
    expect(screen.getByText("آخر 30 يومًا").parentElement!).toHaveTextContent(
      "عيّنة · 30 يومًا",
    );
    unmount();
    renderIn(
      "ar",
      <AgentOverview agent={agents.l1} stats={stats} model={null} />,
    );
    expect(
      screen.getByText("مسار مبرمج (دون مفتاح للنموذج)"),
    ).toBeInTheDocument();
  });
});
