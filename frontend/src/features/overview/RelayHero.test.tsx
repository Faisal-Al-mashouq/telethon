import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { createInitialData } from "@/data/engine";
import { esimAwaitingSnapshot } from "@/test/sentinelFixture";
import { renderIn } from "@/test/render";
import { RelayHero } from "./RelayHero";
import {
  agentStats,
  customersUpdated,
  overviewStats,
  sentinelSummary,
} from "./select";

const NOW = Date.UTC(2026, 11, 7, 9, 0);

function props() {
  const d = createInitialData(NOW);
  return {
    stats: overviewStats(d, NOW),
    agents: agentStats(d, NOW),
    told: customersUpdated(d, NOW),
    l0Resolved: 19,
  };
}

const stages = (name = "The relay's five stages") =>
  within(screen.getByRole("list", { name })).getAllByRole("listitem");

describe("RelayHero", () => {
  it("draws the relay as five stages, in order", () => {
    renderIn("en", <RelayHero {...props()} />);
    expect(
      screen.getByRole("heading", { name: "The relay, live" }),
    ).toBeInTheDocument();
    const names = stages().map((li) => li.dataset.stage);
    expect(names).toEqual(["detect", "diagnose", "approve", "fix", "tell"]);
  });

  it("marks Approve as the reviewer's stage, with the queue and its call to action", () => {
    renderIn("en", <RelayHero {...props()} />);
    const approve = stages()[2];
    expect(approve).toHaveAttribute("aria-current", "step");
    expect(approve).toHaveTextContent("L2 · You");
    expect(approve).toHaveTextContent("6");
    expect(approve).toHaveTextContent("1 past SLA");
    expect(
      within(approve).getByRole("link", { name: /Review 6/ }),
    ).toHaveAttribute("href", "/en/console");
    // The only stage drawn in the accent.
    expect(
      stages().filter((li) => li.querySelector(".bg-accent-soft")),
    ).toEqual([approve]);
  });

  it("labels the AI stages and keeps L0's seeded figure marked as sample", () => {
    renderIn("en", <RelayHero {...props()} />);
    const [detect, diagnose] = stages();
    expect(within(detect).getByRole("img", { name: /AI/ })).toBeInTheDocument();
    expect(
      within(diagnose).getByRole("img", { name: /AI/ }),
    ).toBeInTheDocument();
    expect(detect).toHaveTextContent("+19 resolved on their own");
    expect(within(detect).getByText("Sample")).toBeInTheDocument();
    expect(detect).toHaveTextContent("cases opened · 24 h");
  });

  it("reads calm, not broken, before any customer has been told", () => {
    renderIn("en", <RelayHero {...props()} />);
    const tell = stages()[4];
    expect(tell).toHaveTextContent("0");
    expect(tell).toHaveTextContent("Sent on approval and on fix");
    expect(tell.querySelector(".bg-danger")).toBeNull();
  });

  it("gives screen readers the whole relay in one sentence", () => {
    renderIn("en", <RelayHero {...props()} />);
    expect(
      screen.getByText(/^Right now: 0 with L1, 6 waiting for your review/),
    ).toHaveClass("sr-only");
  });

  it("adds Sentinel's lane, and its fix waiting for a person, without mixing the counts", () => {
    renderIn(
      "en",
      <RelayHero
        {...props()}
        sentinel={sentinelSummary(esimAwaitingSnapshot)}
      />,
    );
    expect(
      screen.getByRole("list", { name: "Sentinel's lane" }),
    ).toBeInTheDocument();
    const approve = stages()[2];
    expect(
      within(approve).getByRole("link", {
        name: "+1 Sentinel fix · 312 customers",
      }),
    ).toHaveAttribute("href", "/en/sentinel");
    expect(stages()[4]).toHaveTextContent(/^5 · Tell/);
  });

  it("leaves Sentinel out entirely when it isn't connected", () => {
    renderIn("en", <RelayHero {...props()} />);
    expect(screen.queryByText(/Sentinel/)).not.toBeInTheDocument();
  });

  it("speaks Arabic", () => {
    renderIn("ar", <RelayHero {...props()} />);
    expect(
      screen.getByRole("heading", { name: "مسار الحالة، مباشر" }),
    ).toBeInTheDocument();
    expect(stages("مراحل المسار الخمس")[2]).toHaveTextContent("L2 · أنت");
  });
});
