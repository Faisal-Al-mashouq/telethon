import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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

  it("marks what L1's model really calls, and the tools that aren't built yet, without a switch", () => {
    renderIn("en", <ToolList agent={agents.l1} />);
    const traces = item("logfire.query_traces");
    expect(traces).toHaveTextContent("Model tool");
    expect(within(traces).getByRole("switch")).toBeInTheDocument();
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

  it("turns a tool off and on", async () => {
    const user = userEvent.setup();
    renderIn("en", <ToolList agent={agents.l1} />);
    const toggle = screen.getByRole("switch", {
      name: "Allow logfire.query_metrics",
    });
    expect(toggle).toBeChecked();
    await user.click(toggle);
    expect(toggle).not.toBeChecked();
    expect(
      useAgentConfig.getState().settings.tools.l1["logfire.query_metrics"],
    ).toBe(false);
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
      screen.getByRole("switch", { name: "السماح بـ orders.read" }),
    ).toBeInTheDocument();
    expect(item("orders.read")).toHaveTextContent("أداة للنموذج");
    expect(item("absher.match_id")).toHaveTextContent("مخطط لها");
    unmount();
    renderIn("ar", <ToolList agent={agents.l0} />);
    expect(item("lookup_order")).toHaveTextContent("خطوة مبرمجة");
  });
});
