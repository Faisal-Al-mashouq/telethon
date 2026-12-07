import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { scenarios } from "@/data/scenarios";
import { renderIn } from "@/test/render";
import { Sparkline } from "./Sparkline";

describe("Sparkline", () => {
  it("describes the metric and its peak for screen readers", () => {
    renderIn("en", <Sparkline series={scenarios[5].evidence.metric} />);
    const chart = screen.getByRole("img");
    expect(chart).toHaveAccessibleName(/eSIM install failures per minute.*13/);
  });

  it("keeps the Arabic peak label right-to-left and isolates only the number and unit", () => {
    renderIn("ar", <Sparkline series={scenarios[6].evidence.metric} />);
    const peak = screen.getByText(/ذروة/);
    expect(peak).not.toHaveAttribute("dir", "ltr");
    expect(peak.textContent).toContain("\u20667/h\u2069");
  });

  it("shows a steady metric as healthy, with no spike", () => {
    renderIn("en", <Sparkline series={scenarios[7].evidence.metric} />);
    expect(screen.getByRole("img")).toHaveAccessibleName(/steady/i);
    expect(screen.queryByText(/Spike began/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Peak/)).not.toBeInTheDocument();
  });
});
