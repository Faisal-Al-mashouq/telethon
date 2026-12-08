import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AMBER_DOTS } from "../dotOrder";
import { DotGrid, FILL_MS } from "./DotGrid";

const states = () =>
  Array.from(screen.getByRole("img", { name: "312 customers" }).children).map(
    (d) => d.getAttribute("data-state"),
  );
const count = (s: string) => states().filter((x) => x === s).length;

describe("DotGrid", () => {
  it("draws exactly 312 dots, 24 to a row", () => {
    render(<DotGrid failing={0} reveal={0} motion label="312 customers" />);
    const grid = screen.getByRole("img", { name: "312 customers" });
    expect(grid.children).toHaveLength(312);
    expect(grid.style.gridTemplateColumns).toBe("repeat(24, 24px)");
  });

  it("fills the failing dots over 1.2 s, or at once under reduced motion", () => {
    const { rerender } = render(
      <DotGrid failing={312} reveal={0} motion label="312 customers" />,
    );
    expect(count("failing")).toBe(0);
    rerender(
      <DotGrid
        failing={312}
        reveal={FILL_MS / 2}
        motion
        label="312 customers"
      />,
    );
    expect(count("failing")).toBeGreaterThan(100);
    expect(count("failing")).toBeLessThan(312);
    rerender(
      <DotGrid failing={312} reveal={0} motion={false} label="312 customers" />,
    );
    expect(count("failing")).toBe(312);
  });

  it("ends with 309 green and the 3 amber ones handed to a person", () => {
    const { container } = render(
      <DotGrid
        failing={312}
        verified={309}
        toPerson={3}
        reveal={Infinity}
        motion
        label="312 customers"
      />,
    );
    expect(count("verified")).toBe(309);
    expect(count("toPerson")).toBe(3);
    const dots = container.querySelectorAll("[data-state]");
    for (const i of AMBER_DOTS)
      expect(dots[i]).toHaveAttribute("data-state", "toPerson");
  });
});
