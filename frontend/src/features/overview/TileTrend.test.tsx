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

  it("draws one line through the week and marks today at its end", () => {
    renderIn("en", <TileTrend points={week} />);
    const svg = screen.getByRole("img");
    const line = svg.querySelector("polyline")!;
    const xs = line
      .getAttribute("points")!
      .trim()
      .split(" ")
      .map((p) => Number(p.split(",")[0]));
    expect(xs).toHaveLength(7);
    expect(xs[6]).toBeGreaterThan(xs[0]);
    const today = svg.querySelector("[data-today]")!;
    expect(Number(today.getAttribute("cx"))).toBe(xs[6]);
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
      .querySelector("polyline")!
      .getAttribute("points")!
      .trim()
      .split(" ")
      .map((p) => Number(p.split(",")[1]));
    expect(new Set(ys).size).toBe(1);
    expect(ys.every(Number.isFinite)).toBe(true);
  });
});
