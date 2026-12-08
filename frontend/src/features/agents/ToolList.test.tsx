import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { agents } from "@/data/agents";
import { initialAgentConfig, useAgentConfig } from "@/store/agentConfig";
import { renderIn } from "@/test/render";
import { ToolList } from "./ToolList";

beforeEach(() => {
  window.localStorage.clear();
  useAgentConfig.setState(initialAgentConfig());
});

const item = (name: string) =>
  screen.getAllByRole("listitem").find((li) => li.textContent?.includes(name))!;

describe("ToolList", () => {
  it("shows each tool's name, purpose, access and the systems it touches", () => {
    renderIn("en", <ToolList agent={agents.l1} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(10);
    const runbooks = item("runbooks.search");
    expect(runbooks).toHaveTextContent("Finds the fault runbook");
    expect(runbooks).toHaveTextContent("Read");
    expect(runbooks).toHaveTextContent("Runbooks");
    expect(item("group_into_incident")).toHaveTextContent("Write");
  });

  it("marks what L1 really calls, and the tools that aren't built yet, without a switch", () => {
    renderIn("en", <ToolList agent={agents.l1} />);
    const traces = item("logfire.query_traces");
    // The scripted L1 calls these too when there's no key, so it's L1's tool, not only the model's.
    expect(traces).toHaveTextContent("L1 tool");
    expect(within(traces).queryByRole("switch")).not.toBeInTheDocument();
    for (const id of ["absher.match_id", "group_into_incident"]) {
      const planned = item(id);
      expect(planned).toHaveTextContent("Planned");
      expect(planned).toHaveTextContent("Not built yet");
      expect(within(planned).queryByRole("switch")).not.toBeInTheDocument();
    }
  });

  it("says L0's steps run in the chat's own code, and claims no handoff that doesn't exist", () => {
    renderIn("en", <ToolList agent={agents.l0} />);
    expect(screen.getByText(/L0's model only talks/)).toBeInTheDocument();
    for (const id of ["lookup_order", "open_case", "send_message"]) {
      const scripted = item(id);
      expect(scripted).toHaveTextContent("Scripted flow");
      expect(within(scripted).queryByRole("switch")).not.toBeInTheDocument();
    }
    const handoff = item("handoff_to_human");
    expect(handoff).toHaveTextContent("Planned");
    expect(within(handoff).queryByRole("switch")).not.toBeInTheDocument();
    expect(handoff).not.toHaveTextContent("Always on");
    expect(handoff).not.toHaveTextContent(
      "Customers can always reach a person.",
    );
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
  });

  it("offers no switch and promises no effect, since nothing in an investigation reads one", () => {
    renderIn("en", <ToolList agent={agents.l1} />);
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
    expect(
      screen.getByText("The tools L1 calls while it investigates."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/takes effect/)).not.toBeInTheDocument();
  });

  it("draws every built tool at full strength, even one a saved setting once turned off", () => {
    useAgentConfig.setState({
      settings: {
        ...useAgentConfig.getState().settings,
        tools: {
          ...useAgentConfig.getState().settings.tools,
          l1: { "aggregator.status": false },
        },
      },
    });
    renderIn("en", <ToolList agent={agents.l1} />);
    expect(item("aggregator.status")).not.toHaveClass("opacity-60");
  });

  it("lists the planned tools in their own group under the built ones", () => {
    renderIn("en", <ToolList agent={agents.l0} />);
    const built = screen.getByRole("list", { name: "Built" });
    const planned = screen.getByRole("list", { name: "Planned" });
    expect(within(built).getAllByRole("listitem")).toHaveLength(3);
    expect(within(planned).getAllByRole("listitem")).toHaveLength(2);
    expect(
      built.compareDocumentPosition(planned) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("mentions the aggregators' own agents only on L1", () => {
    const { unmount } = renderIn("en", <ToolList agent={agents.l1} />);
    expect(screen.getByText(/over MCP/)).toBeInTheDocument();
    unmount();
    renderIn("en", <ToolList agent={agents.l0} />);
    expect(screen.queryByText(/over MCP/)).not.toBeInTheDocument();
  });

  it("speaks Arabic", () => {
    const { unmount } = renderIn("ar", <ToolList agent={agents.l1} />);
    expect(
      screen.getByText("الأدوات التي يستدعيها L1 أثناء التحقيق."),
    ).toBeInTheDocument();
    expect(item("orders.read")).toHaveTextContent("أداة L1");
    expect(item("absher.match_id")).toHaveTextContent("مخطط لها");
    unmount();
    renderIn("ar", <ToolList agent={agents.l0} />);
    expect(item("lookup_order")).toHaveTextContent("خطوة مبرمجة");
    expect(screen.getByText(/لذلك لا يمكن إيقافها/)).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "مخطط لها" })).toBeInTheDocument();
  });
});
