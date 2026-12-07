import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { IncidentTimeline } from "./IncidentTimeline";
import {
  T0,
  MIN,
  customerSide,
  novaFixed,
  rejected,
  seeded,
  unknownOwner,
} from "./__tests__/world";

function items() {
  return within(screen.getByRole("list")).getAllByRole("listitem");
}

describe("IncidentTimeline", () => {
  it("shows the five key events, with what hasn't happened yet marked pending", () => {
    const d = seeded();
    renderIn(
      "en",
      <IncidentTimeline data={d} incident={d.incidents["INC-0409"]} />,
    );
    const list = items();
    expect(list).toHaveLength(5);
    expect(list[0]).toHaveTextContent("First report");
    expect(list[1]).toHaveTextContent("Grouped 3 customers");
    expect(list[2]).toHaveTextContent("Approved by L2");
    expect(list[2]).toHaveTextContent("Waiting for a reviewer");
    expect(list[2]).toHaveAttribute("data-state", "pending");
    expect(list[3]).toHaveTextContent("Sent to Rawabi Connect");
    expect(list[4]).toHaveTextContent("Waiting for Rawabi Connect to fix it");
    // L0's first report and L1's grouping are AI output: tagged, with confidence.
    expect(
      within(list[0]).getByRole("img", {
        name: /Written by AI, \d+% confidence/,
      }),
    ).toBeInTheDocument();
    expect(
      within(list[1]).getByRole("img", {
        name: /Written by AI, \d+% confidence/,
      }),
    ).toBeInTheDocument();
  });

  it("shows who approved, the agent that fixed it and how many customers were told", () => {
    const { d, incident } = novaFixed(22);
    incident.timeline.push({
      kind: "acknowledged",
      at: T0 + 5 * MIN,
      by: "nova-agent",
      actor: "agent",
    });
    renderIn("en", <IncidentTimeline data={d} incident={incident} />);
    const list = items();
    expect(list.map((li) => li.dataset.state)).toEqual(Array(7).fill("done"));
    expect(list[2]).toHaveTextContent("Layla Al-Qahtani");
    expect(list[3]).toHaveTextContent("Sent to Nova Mobile");
    expect(list[4]).toHaveTextContent("Nova Assist");
    expect(list[4]).toHaveTextContent("Agent");
    expect(list[5]).toHaveTextContent("Fix posted");
    expect(list[6]).toHaveTextContent("22 customers updated");
  });

  it("tags the agent's fix as AI output with its confidence", () => {
    const { d, incident } = novaFixed(22);
    const fixed = incident.timeline.find((e) => e.kind === "fixed")!;
    fixed.confidence = 0.94;
    renderIn("en", <IncidentTimeline data={d} incident={incident} />);
    const step = items().find((li) => li.textContent?.includes("Fix posted"))!;
    expect(
      within(step).getByRole("img", { name: /Written by AI, 94% confidence/ }),
    ).toBeInTheDocument();
    expect(step).toHaveTextContent("Agent");
  });

  it("ends with the reviewer's reason when the verdict was rejected", () => {
    const { d, incident } = rejected();
    renderIn("ar", <IncidentTimeline data={d} incident={incident} />);
    const list = items();
    expect(list).toHaveLength(3);
    expect(list[2]).toHaveTextContent("رفضه L2");
    expect(list[2]).toHaveTextContent("ماجد العتيبي");
    expect(list[2]).toHaveTextContent("Retry worked");
  });

  it("talks about the owner plainly when L1 couldn't name one", () => {
    const { d, incident } = unknownOwner();
    renderIn("en", <IncidentTimeline data={d} incident={incident} />);
    const list = items();
    expect(list[3]).toHaveTextContent("Sent to the owner");
    expect(list[4]).toHaveTextContent("Waiting for the owner to fix it");
  });

  it("names the customer as the one fixing it when the fault is on their side", () => {
    const { d, incident } = customerSide();
    renderIn("en", <IncidentTimeline data={d} incident={incident} />);
    const list = items();
    expect(list[3]).toHaveTextContent("Sent to the customer");
    expect(list[4]).toHaveTextContent("Waiting for the customer to fix it");
  });
});
