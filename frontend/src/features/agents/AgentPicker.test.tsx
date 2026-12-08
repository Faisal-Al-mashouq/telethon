import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nav, resetNav } from "@/test/navigation";
import { renderIn } from "@/test/render";
import { AgentPicker } from "./AgentPicker";

vi.mock("next/navigation", async () =>
  (await import("@/test/navigation")).navigationMock(),
);

beforeEach(() => {
  resetNav();
  nav.pathname = "/en/agents";
});

describe("AgentPicker", () => {
  it("links to each agent and marks the one shown", () => {
    renderIn("en", <AgentPicker current="l1" />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Agents" }),
    ).toBeInTheDocument();
    const l0 = screen.getByRole("link", { name: /L0 assistant/ });
    const l1 = screen.getByRole("link", { name: /L1 investigator/ });
    expect(l0).toHaveAttribute("href", "/en/agents?agent=l0");
    expect(l1).toHaveAttribute("href", "/en/agents?agent=l1");
    expect(l1).toHaveAttribute("aria-current", "page");
    expect(l0).not.toHaveAttribute("aria-current");
  });

  it("marks the agents online only when the backend calls a model", () => {
    const { unmount } = renderIn(
      "en",
      <AgentPicker current="l1" model="openai/gpt-oss-120b" />,
    );
    expect(screen.getAllByTitle("Online")).toHaveLength(2);
    unmount();
    renderIn("en", <AgentPicker current="l1" model={null} />);
    expect(screen.queryByTitle("Online")).not.toBeInTheDocument();
    expect(screen.getByTitle("Rule-based (no model key)")).toBeInTheDocument();
    expect(screen.getByTitle("Scripted (no model key)")).toBeInTheDocument();
  });

  it("shows the L2 reviewer as the last step, not as an agent to open", () => {
    renderIn("en", <AgentPicker current="l0" />);
    expect(screen.getByText("L2 reviewer")).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /L2 reviewer/ }),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/until a person approves it/)).toBeInTheDocument();
    expect(screen.getByText("Demo configuration")).toBeInTheDocument();
  });

  it("speaks Arabic", () => {
    renderIn("ar", <AgentPicker current="l0" />);
    expect(screen.getByRole("link", { name: /المساعد L0/ })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByText("مراجع L2")).toBeInTheDocument();
  });
});
