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
});
