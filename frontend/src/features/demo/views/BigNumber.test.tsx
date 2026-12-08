import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BigNumber, COUNT_UP_MS } from "./BigNumber";

const fmt = (n: number) => n.toFixed(Number.isInteger(n) ? 0 : 1);

describe("BigNumber", () => {
  it("counts up from zero to the value over 600 ms", () => {
    const { rerender } = render(
      <BigNumber value={309} format={fmt} reveal={0} motion />,
    );
    expect(screen.getByText("0")).toBeInTheDocument();
    rerender(
      <BigNumber value={309} format={fmt} reveal={COUNT_UP_MS / 2} motion />,
    );
    const mid = Number(screen.getByText(/^\d+$/).textContent);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(309);
    rerender(
      <BigNumber value={309} format={fmt} reveal={COUNT_UP_MS} motion />,
    );
    expect(screen.getByText("309")).toBeInTheDocument();
  });

  it("keeps whole numbers whole while counting, and lands exactly on decimals", () => {
    const { rerender, container } = render(
      <BigNumber value={2.4} format={fmt} reveal={100} motion />,
    );
    expect(container.textContent).toMatch(/^\d\.\d$/);
    rerender(<BigNumber value={2.4} format={fmt} reveal={Infinity} motion />);
    expect(container.textContent).toBe("2.4");
  });

  it("shows the value at once under reduced motion", () => {
    render(
      <BigNumber
        value={15_570_000}
        format={(n) => `SAR ${n}`}
        reveal={0}
        motion={false}
        className="text-[150px]"
      />,
    );
    const n = screen.getByText("SAR 15570000");
    expect(n).toHaveClass("tabular", "text-[150px]");
  });

  it("keeps its line box as tall as the figure whatever size it's given, so the label sits under it", () => {
    render(
      <BigNumber
        value={312}
        format={fmt}
        reveal={Infinity}
        motion
        className="text-[140px] text-danger-fg"
      />,
    );
    // A size class after leading-none used to drop it (tailwind-merge), leaving a 22 px line box.
    expect(screen.getByText("312")).toHaveClass("leading-none", "text-[140px]");
  });
});
