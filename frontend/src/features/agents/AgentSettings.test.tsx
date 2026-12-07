import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { agents, DEFAULT_SETTINGS } from "@/data/agents";
import { initialAgentConfig, useAgentConfig } from "@/store/agentConfig";
import { renderIn } from "@/test/render";
import { AgentSettings } from "./AgentSettings";

beforeEach(() => {
  window.localStorage.clear();
  useAgentConfig.setState(initialAgentConfig());
});

const history = () => screen.getByRole("region", { name: "Change history" });

describe("AgentSettings", () => {
  it("shows L0's limits with their current values", () => {
    renderIn("en", <AgentSettings agent={agents.l0} />);
    expect(
      screen.getByRole("slider", { name: "Hand off below" }),
    ).toHaveAttribute("aria-valuetext", "70%");
    expect(
      screen.getByRole("slider", { name: "Turns before a person" }),
    ).toHaveAttribute("aria-valuetext", "6 turns");
    expect(screen.getByRole("switch", { name: "Voice calls" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Arabic" })).toBeChecked();
  });

  it("keeps order IDs hidden from customers, with no way to turn it off", () => {
    renderIn("en", <AgentSettings agent={agents.l0} />);
    expect(screen.getByText("Never show order IDs")).toBeInTheDocument();
    expect(
      screen.queryByRole("switch", { name: "Never show order IDs" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Locked on")).toBeInTheDocument();
  });

  it("saves a change and logs who made it", () => {
    renderIn("en", <AgentSettings agent={agents.l0} />);
    fireEvent.change(
      screen.getByRole("slider", { name: "Turns before a person" }),
      { target: { value: "8" } },
    );
    expect(useAgentConfig.getState().settings.l0.maxTurns).toBe(8);
    const entry = within(history()).getByRole("listitem");
    expect(entry).toHaveTextContent("Turns before a person: 8 turns");
    expect(entry).toHaveTextContent("Layla Al-Qahtani");
  });

  it("won't leave L0 without a language", async () => {
    const user = userEvent.setup();
    renderIn("en", <AgentSettings agent={agents.l0} />);
    await user.click(screen.getByRole("checkbox", { name: "English" }));
    expect(useAgentConfig.getState().settings.l0.languages).toEqual(["ar"]);
    expect(screen.getByRole("checkbox", { name: "Arabic" })).toBeDisabled();
  });

  it("lets L1 name the customer, and always allows Unknown", async () => {
    const user = userEvent.setup();
    renderIn("en", <AgentSettings agent={agents.l1} />);
    const customer = screen.getByRole("checkbox", { name: "Customer" });
    expect(customer).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Unknown" })).toBeDisabled();
    await user.click(customer);
    expect(useAgentConfig.getState().settings.l1.owners).toEqual([
      "soob",
      "aggregator",
      "unknown",
    ]);
    expect(
      screen.getByText("A person approves every verdict"),
    ).toBeInTheDocument();
  });

  it("shows only this agent's history", () => {
    useAgentConfig.getState().update("l0", "voice", false);
    renderIn("en", <AgentSettings agent={agents.l1} />);
    expect(within(history()).getByText("No changes yet.")).toBeInTheDocument();
  });

  it("resets the agent to its defaults", async () => {
    const user = userEvent.setup();
    useAgentConfig.getState().update("l1", "timeBudget", 60);
    renderIn("en", <AgentSettings agent={agents.l1} />);
    await user.click(screen.getByRole("button", { name: "Reset to defaults" }));
    expect(useAgentConfig.getState().settings.l1).toEqual(DEFAULT_SETTINGS.l1);
    expect(within(history()).getAllByRole("listitem")[0]).toHaveTextContent(
      "Reset to defaults",
    );
  });

  it("speaks Arabic", () => {
    renderIn("ar", <AgentSettings agent={agents.l1} />);
    expect(
      screen.getByRole("slider", { name: "تحديد المسؤول من ثقة" }),
    ).toHaveAttribute("aria-valuetext", expect.stringContaining("50"));
    expect(screen.getByRole("checkbox", { name: "العميل" })).toBeChecked();
  });
});
