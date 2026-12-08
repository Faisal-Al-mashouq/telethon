import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { createInitialData } from "@/data/engine";
import type { SentinelSnapshot } from "@/features/sentinel/types";
import {
  esimAwaitingSnapshot,
  esimRunning,
  openingSnapshot,
  paymentIncident,
} from "@/test/sentinelFixture";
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

const live = (s: SentinelSnapshot) =>
  ({ status: "live", summary: sentinelSummary(s) }) as const;
const item = (name: string) => screen.getByRole("listitem", { name });
const figure = (li: HTMLElement) =>
  li.querySelector("[data-figure]")?.textContent;

describe("ProofStrip", () => {
  it("titles the row like the relay's own heading, not as a faint label", () => {
    renderIn("en", <ProofStrip {...props()} />);
    expect(
      screen.getByRole("heading", { name: "What it achieved" }),
    ).toHaveClass("text-sm", "font-semibold");
  });

  it("draws its figures at least as large as the relay's stage numbers", () => {
    renderIn("en", <ProofStrip {...props()} />);
    expect(item("Hours, not days").querySelector("[data-figure]")).toHaveClass(
      "text-[1.75rem]",
    );
  });

  it("leads 'hours, not days' with the longest fix, and says the seeded cases supplied it", () => {
    renderIn("en", <ProofStrip {...props()} />);
    const hours = item("Hours, not days");
    expect(figure(hours)).toBe("3h 52m");
    expect(hours).toHaveTextContent("· 2 fixes on record");
    expect(hours).toHaveTextContent("median 2h 53m");
    expect(hours).toHaveTextContent("2 of 2 from the seeded cases");
    expect(hours).toHaveTextContent("Before CaseRelay: days, by email");
    expect(hours).not.toHaveTextContent(/in this demo/);
  });

  it("drops the seeded note once every fix happened live", () => {
    renderIn(
      "en",
      <ProofStrip
        {...props()}
        fixes={{ count: 1, seeded: 0, longestMs: 60_000, medianMs: 60_000 }}
      />,
    );
    expect(item("Hours, not days")).not.toHaveTextContent(/seeded/);
  });

  it("says plainly when there is no fix yet, instead of a zero", () => {
    renderIn("en", <ProofStrip {...props()} fixes={{ count: 0, seeded: 0 }} />);
    expect(item("Hours, not days")).toHaveTextContent(
      "No fixes yet in this demo",
    );
  });

  it("shows that a person approved every relay diagnosis, and how many were seeded", () => {
    renderIn("en", <ProofStrip {...props()} />);
    const person = item("A person approves");
    expect(figure(person)).toBe("3 of 3");
    expect(person).toHaveTextContent("3 of 3 from the seeded cases");
  });

  it("leaves Sentinel's sentence out in local mode", () => {
    renderIn("en", <ProofStrip {...props()} />);
    expect(item("A person approves")).not.toHaveTextContent(/Sentinel/);
  });

  it("records the big Sentinel fix a person approved, or the one waiting for one", () => {
    const { unmount } = renderIn(
      "en",
      <ProofStrip
        {...props()}
        sentinel={live({
          ...esimAwaitingSnapshot,
          incidents: [esimRunning, paymentIncident],
        })}
      />,
    );
    expect(item("A person approves")).toHaveTextContent(
      "Sentinel: 1 big fix approved by a person · 312 customers",
    );
    unmount();
    renderIn(
      "en",
      <ProofStrip {...props()} sentinel={live(esimAwaitingSnapshot)} />,
    );
    expect(item("A person approves")).toHaveTextContent(
      "Sentinel: 1 big fix waits for a person · 312 customers",
    );
  });

  it("states the rule for Sentinel when nothing big has come up", () => {
    renderIn(
      "en",
      <ProofStrip {...props()} sentinel={live(openingSnapshot)} />,
    );
    expect(item("A person approves")).toHaveTextContent(
      "Sentinel's fixes for over 200 customers, or on a partner's systems, wait for one too",
    );
  });

  it("makes 'AI you can check' checkable: evidence on every verdict, the unsure ones flagged", () => {
    renderIn("en", <ProofStrip {...props()} />);
    const ai = item("AI you can check");
    expect(figure(ai)).toBe("9 of 9");
    expect(ai).toHaveTextContent(
      "L1 verdicts with the evidence attached, last 24 h",
    );
    expect(ai).toHaveTextContent(
      "3 under 60% confidence, flagged for a closer look",
    );
    expect(ai).toHaveTextContent(/L1's own confidence, avg \d+%/);
    expect(
      within(ai).getByRole("img", { name: "Written by AI" }),
    ).toBeVisible();
    expect(ai).toHaveTextContent(/Reviewers kept \d+% of L1's verdicts/);
    expect(within(ai).getByText("Sample · 30 days")).toBeInTheDocument();
  });

  it("keeps three cards in local mode", () => {
    renderIn("en", <ProofStrip {...props()} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.queryByText("Found before the call")).not.toBeInTheDocument();
  });

  it("keeps Sentinel's card, and the four columns, while it connects or misses polls", () => {
    const { unmount } = renderIn(
      "en",
      <ProofStrip {...props()} sentinel={{ status: "pending" }} />,
    );
    expect(screen.getAllByRole("listitem")).toHaveLength(4);
    expect(item("Found before the call")).toHaveTextContent(
      "Connecting to Sentinel…",
    );
    unmount();
    renderIn("en", <ProofStrip {...props()} sentinel={{ status: "lost" }} />);
    expect(item("Found before the call")).toHaveTextContent(
      "Can't reach Sentinel right now",
    );
  });

  it("counts the customers Sentinel found affected, and the contacts from them", () => {
    renderIn(
      "en",
      <ProofStrip {...props()} sentinel={live(esimAwaitingSnapshot)} />,
    );
    const before = item("Found before the call");
    expect(figure(before)).toBe("349");
    expect(before).toHaveTextContent(
      "customers found affected by Sentinel, not by a call",
    );
    expect(before).toHaveTextContent("0 contacts from them");
    expect(before).not.toHaveTextContent(/told/);
  });

  it("reads as watching, not as zero or a repeated count, while Sentinel has found nothing", () => {
    renderIn(
      "en",
      <ProofStrip {...props()} sentinel={live(openingSnapshot)} />,
    );
    const before = item("Found before the call");
    // A figure-sized word fills the slot, so the card doesn't read as a missing tile.
    expect(figure(before)).toBe("Watching");
    expect(before).toHaveTextContent(
      "Nothing found yet. Customers hit by a fault show here once Sentinel finds it.",
    );
    expect(before).not.toHaveTextContent(/12,000/);
    expect(figure(before)).not.toBe("0");
  });

  it("says the same in Arabic while Sentinel has found nothing", () => {
    renderIn(
      "ar",
      <ProofStrip {...props()} sentinel={live(openingSnapshot)} />,
    );
    const before = item("قبل أن يتصلوا");
    expect(figure(before)).toBe("يراقب");
    expect(before).toHaveTextContent("لا خلل حتى الآن");
  });

  it("speaks Arabic, formally", () => {
    renderIn("ar", <ProofStrip {...props()} />);
    expect(
      screen.getByRole("heading", { name: "النتائج" }),
    ).toBeInTheDocument();
    expect(figure(item("ساعات لا أيام"))).toBe("3س 52د");
  });
});
