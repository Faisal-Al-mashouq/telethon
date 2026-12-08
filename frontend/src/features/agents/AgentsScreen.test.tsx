import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  AGENT_SETTINGS_KEY,
  initialAgentConfig,
  useAgentConfig,
} from "@/store/agentConfig";
import { useDemo } from "@/store/demo";
import { nav, resetNav } from "@/test/navigation";
import { renderIn } from "@/test/render";
import { AgentsScreen } from "./AgentsScreen";

vi.mock("next/navigation", async () =>
  (await import("@/test/navigation")).navigationMock(),
);

beforeEach(() => {
  resetNav();
  nav.pathname = "/en/agents";
  window.localStorage.clear();
  useAgentConfig.setState(initialAgentConfig());
  useDemo.getState().reset();
  useDemo.setState({ ready: true });
});

const agentHeading = () => screen.getByRole("heading", { level: 2 });

describe("AgentsScreen", () => {
  it("opens on L0's knowledge", () => {
    renderIn("en", <AgentsScreen />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Agents" }),
    ).toBeInTheDocument();
    expect(agentHeading()).toHaveTextContent("L0 assistant");
    expect(screen.getByRole("tab", { name: "Knowledge" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Customer FAQ");
  });

  it("shows L1 from the address, with numbers from the demo", () => {
    nav.search = "agent=l1";
    renderIn("en", <AgentsScreen />);
    expect(agentHeading()).toHaveTextContent("L1 investigator");
    expect(screen.getByText("Average confidence")).toBeInTheDocument();
    expect(screen.getByRole("tabpanel")).toHaveTextContent(
      "Aggregator error codes",
    );
  });

  it("falls back to L0 for an unknown agent", () => {
    nav.search = "agent=l9";
    renderIn("en", <AgentsScreen />);
    expect(agentHeading()).toHaveTextContent("L0 assistant");
  });

  it("switches tabs through the address", async () => {
    const user = userEvent.setup();
    nav.search = "agent=l1";
    renderIn("en", <AgentsScreen />);
    await user.click(screen.getByRole("tab", { name: "Tools" }));
    expect(nav.replace).toHaveBeenCalledWith("/en/agents?agent=l1&tab=tools", {
      scroll: false,
    });
  });

  it("moves between tabs with the arrow keys, mirrored in Arabic", async () => {
    const user = userEvent.setup();
    nav.pathname = "/ar/agents";
    renderIn("ar", <AgentsScreen />);
    screen.getByRole("tab", { name: "المعرفة" }).focus();
    await user.keyboard("{ArrowLeft}");
    expect(nav.replace).toHaveBeenCalledWith("/ar/agents?tab=tools", {
      scroll: false,
    });
  });

  it("shows the tools and settings tabs", () => {
    nav.search = "agent=l1&tab=tools";
    const { unmount } = renderIn("en", <AgentsScreen />);
    expect(screen.getByRole("tabpanel")).toHaveTextContent("deploys.recent");
    unmount();
    nav.search = "agent=l1&tab=settings";
    renderIn("en", <AgentsScreen />);
    expect(
      screen.getByRole("checkbox", { name: "Customer" }),
    ).toBeInTheDocument();
  });

  it("counts the built tools on the Tools tab, the same number its first group lists", () => {
    nav.search = "agent=l0&tab=tools";
    renderIn("en", <AgentsScreen />);
    expect(screen.getByRole("tab", { name: /Tools/ })).toHaveTextContent(
      /^Tools3$/,
    );
    expect(
      screen
        .getAllByRole("listitem")
        .filter((li) => li.closest("ul[aria-label='Built']")),
    ).toHaveLength(3);
  });

  it("counts only the tools that exist on the Tools tab, not the planned ones", () => {
    nav.search = "agent=l1";
    const { unmount } = renderIn("en", <AgentsScreen />);
    expect(screen.getByRole("tab", { name: /Tools/ })).toHaveTextContent(
      /^Tools8$/,
    );
    unmount();
    nav.search = "agent=l0";
    renderIn("en", <AgentsScreen />);
    expect(screen.getByRole("tab", { name: /Tools/ })).toHaveTextContent(
      /^Tools3$/,
    );
  });

  it("loads this device's saved settings", () => {
    window.localStorage.setItem(
      AGENT_SETTINGS_KEY,
      JSON.stringify({ settings: { l1: { ownerConfidence: 0.7 } } }),
    );
    nav.search = "agent=l1&tab=settings";
    renderIn("en", <AgentsScreen />);
    expect(
      screen.getByRole("slider", { name: "Name an owner from" }),
    ).toHaveAttribute("aria-valuetext", "70%");
  });

  it("shows a loading skeleton until the demo is loaded", () => {
    useDemo.setState({ ready: false });
    renderIn("en", <AgentsScreen />);
    expect(
      screen.getByRole("status", { name: "Loading…" }),
    ).toBeInTheDocument();
  });

  it("shows the error state with a retry", () => {
    nav.search = "state=error";
    renderIn("en", <AgentsScreen />);
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load this");
  });

  it("shows the empty state", () => {
    nav.search = "state=empty";
    renderIn("en", <AgentsScreen />);
    expect(screen.getByText("No agents connected")).toBeInTheDocument();
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
  });

  it("speaks Arabic", () => {
    nav.pathname = "/ar/agents";
    nav.search = "agent=l1";
    renderIn("ar", <AgentsScreen />);
    expect(
      screen.getByRole("heading", { level: 1, name: "الوكلاء" }),
    ).toBeInTheDocument();
    expect(agentHeading()).toHaveTextContent("المحقق L1");
  });
});
