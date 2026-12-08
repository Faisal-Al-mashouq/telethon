import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { STAGED_RELAY, stagedRelay } from "../stagedRelay";
import { PartnerFixStep, trackerStatus } from "./PartnerFixStep";

const marks = { preparedAt: 0, spawnedAt: 20_000, approvedAt: 30_000 };
const at = (ms: number) => stagedRelay(marks, 30_000 + ms);

describe("trackerStatus", () => {
  it("moves Hana's tracker with the relay", () => {
    expect(trackerStatus(stagedRelay({ preparedAt: 0 }, 20_000))).toBe(
      "diagnosing",
    );
    expect(trackerStatus(at(0))).toBe("with_provider");
    expect(trackerStatus(at(STAGED_RELAY.fixMs))).toBe("fixed");
  });
});

describe("PartnerFixStep", () => {
  it("waits for Nova Assist, with the SLA running", () => {
    const { container } = renderIn(
      "en",
      <PartnerFixStep relay={at(0)} now={30_000} />,
    );
    expect(screen.getByText("Nova Mobile's queue")).toBeInTheDocument();
    expect(
      screen.getByText("Nova Assist · connected over MCP"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Waiting for Nova Assist to pick it up"),
    ).toBeInTheDocument();
    expect(container.querySelector("[data-sla]")).toHaveTextContent(
      "4h 0m left in the SLA",
    );
  });

  it("lists the agent's steps as they land, then the time to fix", () => {
    const fixed = at(STAGED_RELAY.fixMs);
    const { container } = renderIn(
      "en",
      <PartnerFixStep relay={fixed} now={30_000 + STAGED_RELAY.fixMs} />,
    );
    expect(
      [...container.querySelectorAll("[data-agent-steps] li")].map((li) =>
        li.getAttribute("data-kind"),
      ),
    ).toEqual(["acknowledged", "status", "fix"]);
    expect(container.querySelector("[data-fixed-in]")).toHaveTextContent(
      "Fixed in 17 s",
    );
    expect(container.querySelector("[data-sla]")).toBeNull();
  });

  it("shows Hana's phone with her Arabic updates", () => {
    const fixed = at(STAGED_RELAY.fixMs);
    const { container } = renderIn(
      "en",
      <PartnerFixStep relay={fixed} now={30_000 + STAGED_RELAY.fixMs} />,
    );
    const chat = container.querySelector("[data-stage-chat]")!;
    expect(chat).toHaveAttribute("lang", "ar");
    expect(chat).toHaveTextContent(fixed.updates[1].body);
  });

  it("reads in Arabic", () => {
    renderIn(
      "ar",
      <PartnerFixStep
        relay={at(STAGED_RELAY.fixMs)}
        now={30_000 + STAGED_RELAY.fixMs}
      />,
    );
    expect(screen.getByText("أُصلحت خلال 17 ث")).toBeInTheDocument();
    expect(screen.getByText("مساعد نوفا · متصل عبر MCP")).toBeInTheDocument();
  });
});
