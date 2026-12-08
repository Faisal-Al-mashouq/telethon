import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { createInitialData } from "@/data/engine";
import { esimAwaitingSnapshot, openingSnapshot } from "@/test/sentinelFixture";
import { renderIn } from "@/test/render";
import { ProofStrip } from "./ProofStrip";
import { agentStats, approvalAudit, fixTimes, sentinelSummary } from "./select";

const NOW = Date.UTC(2026, 11, 7, 9, 0);

function props() {
  const d = createInitialData(NOW);
  return {
    fixes: fixTimes(d),
    audit: approvalAudit(d),
    agents: agentStats(d, NOW),
  };
}

const item = (name: string) => screen.getByRole("listitem", { name });

describe("ProofStrip", () => {
  it("leads 'hours, not days' with the longest fix and how many there were", () => {
    renderIn("en", <ProofStrip {...props()} />);
    const hours = item("Hours, not days");
    expect(hours).toHaveTextContent("3h 52m");
    expect(hours).toHaveTextContent("· 2 fixes");
    expect(hours).toHaveTextContent("median 2h 53m");
    expect(hours).toHaveTextContent("Before CaseRelay: days, by email");
  });

  it("says plainly when there is no fix yet, instead of a zero", () => {
    renderIn("en", <ProofStrip {...props()} fixes={{ count: 0 }} />);
    expect(item("Hours, not days")).toHaveTextContent(
      "No fixes yet in this demo",
    );
  });

  it("shows that a person approved every relay diagnosis, scoped honestly", () => {
    renderIn("en", <ProofStrip {...props()} />);
    const person = item("A person approves");
    expect(person).toHaveTextContent("3 of 3");
    expect(person).toHaveTextContent("Sentinel fixes for over 200 customers");
  });

  it("tags L1's confidence as AI and its 30-day record as sample", () => {
    renderIn("en", <ProofStrip {...props()} />);
    const ai = item("AI you can check");
    expect(ai).toHaveTextContent(/^AI you can check\d+%/);
    expect(
      within(ai).getByRole("img", { name: "Written by AI" }),
    ).toBeVisible();
    expect(ai).toHaveTextContent(/Reviewers kept \d+% of L1's verdicts/);
    expect(within(ai).getByText("Sample · 30 days")).toBeInTheDocument();
  });

  it("hides 'found before the call' when Sentinel isn't connected", () => {
    renderIn("en", <ProofStrip {...props()} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.queryByText("Found before the call")).not.toBeInTheDocument();
  });

  it("shows what Sentinel told customers before they called", () => {
    renderIn(
      "en",
      <ProofStrip
        {...props()}
        sentinel={sentinelSummary(esimAwaitingSnapshot)}
      />,
    );
    const before = item("Found before the call");
    expect(before).toHaveTextContent("37");
    expect(before).toHaveTextContent("0 called us anyway");
  });

  it("reads as watching, not as zero, while Sentinel has found nothing", () => {
    renderIn(
      "en",
      <ProofStrip {...props()} sentinel={sentinelSummary(openingSnapshot)} />,
    );
    const before = item("Found before the call");
    expect(before).toHaveTextContent("All clear");
    expect(before).toHaveTextContent(
      "12,000 lines watched · nothing found yet",
    );
  });

  it("speaks Arabic", () => {
    renderIn("ar", <ProofStrip {...props()} />);
    expect(item("ساعات، مو أيام")).toHaveTextContent("3س 52د");
  });
});
