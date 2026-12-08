import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { TileTrend } from "./TileTrend";

const week = [4, 7, 5, 8, 3, 5, 6];

describe("TileTrend", () => {
  it("reads out the week, oldest first, as sample days ending on today's live figure", () => {
    renderIn("en", <TileTrend points={week} />);
    expect(
      screen.getByRole("img", {
        name: "Sample trend, last 7 days, oldest first: 4, 7, 5, 8, 3, 5. Today, live: 6.",
      }),
    ).toBeInTheDocument();
  });

  it("says the same in Arabic", () => {
    renderIn("ar", <TileTrend points={week} />);
    expect(
      screen.getByRole("img", {
        name: "عيّنة: اتجاه آخر 7 أيام، من الأقدم: 4، و7، و5، و8، و3، و5. اليوم، مباشر: 6.",
      }),
    ).toBeInTheDocument();
  });

  it("draws the six sample days dashed, then a solid step into today's live dot", () => {
    renderIn("en", <TileTrend points={week} />);
    const svg = screen.getByRole("img");
    const sample = svg.querySelector("[data-sample]")!;
    const xs = sample
      .getAttribute("points")!
      .trim()
      .split(" ")
      .map((p) => Number(p.split(",")[0]));
    expect(xs).toHaveLength(6);
    expect(sample).toHaveAttribute("stroke-dasharray");
    const live = svg.querySelector("[data-live]")!;
    expect(live).not.toHaveAttribute("stroke-dasharray");
    expect(Number(live.getAttribute("x1"))).toBe(xs[5]);
    const today = svg.querySelector("[data-today]")!;
    expect(Number(live.getAttribute("x2"))).toBe(
      Number(today.getAttribute("cx")),
    );
    expect(Number(today.getAttribute("cx"))).toBeGreaterThan(xs[5]);
  });

  it("keeps the accent for the reviewer's stage; every other trend marks today in ink", () => {
    const { unmount } = renderIn("en", <TileTrend points={week} />);
    expect(
      screen.getByRole("img").querySelector("[data-today]"),
    ).toHaveAttribute("fill", "var(--color-fg-muted)");
    unmount();
    renderIn("en", <TileTrend points={week} accent />);
    expect(
      screen.getByRole("img").querySelector("[data-today]"),
    ).toHaveAttribute("fill", "var(--color-accent)");
  });

  it("keeps time running left to right in Arabic too", () => {
    renderIn("ar", <TileTrend points={week} />);
    const svg = screen.getByRole("img");
    expect(svg).toHaveAttribute("direction", "ltr");
    expect(svg.getAttribute("class")).not.toMatch(/scale-x/);
  });

  it("stays on the baseline when every day is zero", () => {
    renderIn("en", <TileTrend points={[0, 0, 0, 0, 0, 0, 0]} />);
    const ys = screen
      .getByRole("img")
      .querySelector("[data-sample]")!
      .getAttribute("points")!
      .trim()
      .split(" ")
      .map((p) => Number(p.split(",")[1]));
    expect(new Set(ys).size).toBe(1);
    expect(ys.every(Number.isFinite)).toBe(true);
  });
});
