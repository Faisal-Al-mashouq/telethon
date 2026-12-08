import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ARTBOARD, StageFrame, fitScale } from "./StageFrame";

describe("fitScale", () => {
  it("fits the 1920 × 1080 artboard into the window, letterboxed", () => {
    expect(fitScale(1920, 1080)).toBe(1);
    expect(fitScale(1366, 768)).toBeCloseTo(0.7111, 4);
    // A tall window: the width decides.
    expect(fitScale(960, 1080)).toBe(0.5);
    // A wide one: the height decides.
    expect(fitScale(3840, 1080)).toBe(1);
    expect(fitScale(0, 768)).toBe(0);
  });
});

describe("StageFrame", () => {
  it("lays the content out on a fixed artboard, scaled to the window", () => {
    render(
      <StageFrame label="Demo">
        <p>frame</p>
      </StageFrame>,
    );
    const board = screen.getByRole("region", { name: "Demo" });
    expect(board).toHaveStyle({
      width: `${ARTBOARD.width}px`,
      height: `${ARTBOARD.height}px`,
    });
    expect(board.style.transform).toMatch(/^scale\(/);
    expect(screen.getByText("frame")).toBeInTheDocument();
    // It fills the window above the presenter bar, with nothing to scroll.
    expect(board.parentElement).toHaveClass(
      "fixed",
      "bottom-[var(--presenter-h)]",
      "overflow-hidden",
    );
  });
});

describe("the stage's light theme", () => {
  it("forces light on <html> while mounted and puts back what was there", () => {
    document.documentElement.setAttribute("data-theme", "dark");
    const { unmount } = render(
      <StageFrame label="Demo">
        <p>frame</p>
      </StageFrame>,
    );
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    unmount();
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    document.documentElement.removeAttribute("data-theme");
  });

  it("gives the artboard a line height that scales with each text size", () => {
    render(
      <StageFrame label="Demo">
        <p>frame</p>
      </StageFrame>,
    );
    expect(screen.getByRole("region", { name: "Demo" })).toHaveClass(
      "leading-[1.25]",
    );
  });
});
