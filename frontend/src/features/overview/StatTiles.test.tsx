import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { StatTiles } from "./StatTiles";
import type { OverviewStats } from "./select";

const stats: OverviewStats = {
  review: 6,
  overdue: 1,
  investigating: 2,
  withOwner: 1,
  ownerOverdue: 0,
  fixed24h: 1,
};

describe("StatTiles", () => {
  it("links each number to the screen that holds those cases", () => {
    renderIn("en", <StatTiles stats={stats} />);
    const review = screen.getByRole("link", { name: /Needs review/ });
    expect(review).toHaveAttribute("href", "/en/console");
    expect(review).toHaveTextContent("6");
    expect(review).toHaveTextContent("1 past SLA");

    const investigating = screen.getByRole("link", {
      name: /L1 investigating/,
    });
    expect(investigating).toHaveAttribute("href", "/en/console");
    expect(investigating).toHaveTextContent("2");

    const withOwner = screen.getByRole("link", { name: /With owners/ });
    expect(withOwner).toHaveAttribute("href", "/en/incidents");
    expect(withOwner).toHaveTextContent("Waiting on a fix");

    const fixed = screen.getByRole("link", { name: /Fixed/ });
    expect(fixed).toHaveAttribute("href", "/en/scorecard");
    expect(fixed).toHaveTextContent("Last 24 hours");
  });

  it("says when everything is on time, and when an aggregator is late", () => {
    renderIn(
      "en",
      <StatTiles stats={{ ...stats, overdue: 0, ownerOverdue: 2 }} />,
    );
    expect(
      screen.getByRole("link", { name: /Needs review/ }),
    ).toHaveTextContent("All within SLA");
    expect(screen.getByRole("link", { name: /With owners/ })).toHaveTextContent(
      "2 past aggregator SLA",
    );
  });

  it("speaks Arabic and keeps the locale in each link", () => {
    renderIn("ar", <StatTiles stats={stats} />);
    const list = screen.getByRole("list", { name: "لمحة سريعة" });
    const links = within(list).getAllByRole("link");
    expect(links.map((a) => a.getAttribute("href"))).toEqual([
      "/ar/console",
      "/ar/console",
      "/ar/incidents",
      "/ar/scorecard",
    ]);
    expect(links[0]).toHaveTextContent("بانتظار المراجعة");
  });
});
