import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  esimAwaitingSnapshot,
  fullDemoSnapshot,
  openingSnapshot,
} from "@/test/sentinelFixture";
import { renderIn } from "@/test/render";
import { sentinelSummary } from "./select";
import { SentinelLane } from "./SentinelLane";

const cells = () =>
  within(screen.getByRole("list", { name: "Sentinel's lane" })).getAllByRole(
    "listitem",
  );

describe("SentinelLane", () => {
  it("collapses to one calm line while everything is clear", () => {
    renderIn("en", <SentinelLane summary={sentinelSummary(openingSnapshot)} />);
    expect(
      screen.getByText("All clear · 12,000 lines watched"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Open Sentinel/ })).toHaveAttribute(
      "href",
      "/en/sentinel",
    );
  });

  it("runs under the same five stages once it has caught something", () => {
    renderIn(
      "en",
      <SentinelLane summary={sentinelSummary(esimAwaitingSnapshot)} />,
    );
    const [detect, attribute, approve, fix, tell] = cells();
    expect(detect).toHaveTextContent("2 incidents");
    expect(detect).toHaveTextContent("349 customers hit · found in 0.4 s");
    expect(within(attribute).getByRole("img", { name: /90%/ })).toBeVisible();
    expect(approve).toHaveTextContent("1 fix waits for a person");
    expect(approve).toHaveTextContent("312 customers");
    expect(fix).toHaveTextContent("0 fixing");
    expect(tell).toHaveTextContent("37 told first");
    expect(tell).toHaveTextContent("0 called us");
  });

  it("says small fixes run on their own when none waits for a person", () => {
    renderIn(
      "en",
      <SentinelLane summary={sentinelSummary(fullDemoSnapshot)} />,
    );
    const approve = cells()[2];
    expect(approve).toHaveTextContent("Small fixes run on their own");
    expect(approve).toHaveTextContent(
      `${fullDemoSnapshot.humanQueue.length} lines handed to a person`,
    );
  });

  it("never shows a phone number or subscriber id", () => {
    const { container } = renderIn(
      "en",
      <SentinelLane summary={sentinelSummary(fullDemoSnapshot)} />,
    );
    for (const p of fullDemoSnapshot.humanQueue) {
      expect(container).not.toHaveTextContent(p.msisdnMasked);
      expect(container).not.toHaveTextContent(p.subscriberId);
    }
  });

  it("speaks Arabic", () => {
    renderIn("ar", <SentinelLane summary={sentinelSummary(openingSnapshot)} />);
    expect(
      screen.getByText("كل شي سليم · 12,000 خط تحت المراقبة"),
    ).toBeInTheDocument();
  });
});
