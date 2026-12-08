import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { createInitialData } from "@/data/engine";
import { renderIn } from "@/test/render";
import { NeedsReview } from "./NeedsReview";
import { needsReview } from "./select";

const NOW = Date.UTC(2026, 11, 7, 9, 0);
let data = createInitialData(NOW);

beforeEach(() => {
  data = createInitialData(NOW);
});

function renderList(locale: "en" | "ar" = "en") {
  const entries = needsReview(data, NOW);
  return renderIn(
    locale,
    <NeedsReview data={data} entries={entries} total={6} now={NOW} />,
  );
}

describe("NeedsReview", () => {
  it("lists the most urgent cases, each opening in the console", () => {
    renderList();
    const list = screen.getByRole("list", { name: "Most urgent cases" });
    const rows = within(list).getAllByRole("link");
    expect(rows).toHaveLength(5);
    expect(rows[0]).toHaveAttribute("href", "/en/console?case=CR-24814");
    expect(rows[1]).toHaveAttribute("href", "/en/console?case=CR-24811");
  });

  it("shows L1's owner with its AI tag, and the SLA clock, on every row", () => {
    renderList();
    const rows = within(
      screen.getByRole("list", { name: "Most urgent cases" }),
    ).getAllByRole("link");
    for (const row of rows) {
      // Confidence stays inside the case; the list only marks the owner as L1's call.
      expect(
        within(row).getByRole("img", { name: "Written by AI" }),
      ).toBeInTheDocument();
      expect(row).not.toHaveTextContent(/%/);
    }
    expect(rows[0]).toHaveTextContent("Sahab Telecom");
    expect(rows[0]).toHaveTextContent(/over/);
    expect(rows[1]).toHaveTextContent(/left/);
  });

  it("counts the customers behind an incident", () => {
    renderList();
    const incident = screen.getByRole("link", { name: /3 customers/ });
    expect(incident).toHaveAttribute("href", "/en/console?case=CR-24818");
  });

  it("links to the whole review queue", () => {
    renderList();
    expect(
      screen.getByRole("link", { name: "Open all 6 in Review" }),
    ).toHaveAttribute("href", "/en/console");
  });

  it("says so when nothing is waiting", () => {
    renderIn(
      "en",
      <NeedsReview data={data} entries={[]} total={0} now={NOW} />,
    );
    expect(screen.getByText(/You're all caught up/)).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("speaks Arabic", () => {
    renderList("ar");
    expect(
      screen.getByRole("heading", { name: "بانتظار مراجعتك" }),
    ).toBeInTheDocument();
    const rows = within(screen.getByRole("list")).getAllByRole("link");
    expect(rows[0]).toHaveAttribute("href", "/ar/console?case=CR-24814");
  });
  it("sits on an opaque card, so small text never lies on the page gradient", () => {
    renderList();
    expect(
      screen.getByRole("region", { name: "Needs your review" }),
    ).toHaveClass("bg-surface", "shadow-e1");
  });
});
