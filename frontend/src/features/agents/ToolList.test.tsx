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
    const absher = item("absher.match_id");
    expect(absher).toHaveTextContent("without seeing it in full");
    expect(absher).toHaveTextContent("Read");
    expect(absher).toHaveTextContent("Absher");
    expect(item("group_into_incident")).toHaveTextContent("Write");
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

  it("keeps the human handoff on and says why", () => {
    renderIn("en", <ToolList agent={agents.l0} />);
    const handoff = item("handoff_to_human");
    expect(within(handoff).queryByRole("switch")).not.toBeInTheDocument();
    expect(handoff).toHaveTextContent("Always on");
    expect(handoff).toHaveTextContent("Customers can always reach a person.");
  });

  it("mentions the aggregators' own agents only on L1", () => {
    const { unmount } = renderIn("en", <ToolList agent={agents.l1} />);
    expect(screen.getByText(/over MCP/)).toBeInTheDocument();
    unmount();
    renderIn("en", <ToolList agent={agents.l0} />);
    expect(screen.queryByText(/over MCP/)).not.toBeInTheDocument();
  });

  it("speaks Arabic", () => {
    renderIn("ar", <ToolList agent={agents.l0} />);
    expect(
      screen.getByRole("switch", { name: "السماح بـ lookup_order" }),
    ).toBeInTheDocument();
    expect(item("handoff_to_human")).toHaveTextContent("مفعّلة دائمًا");
  });
});
