import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Chip } from "./Chip";

describe("Chip", () => {
  it("renders its label with the requested tone", () => {
    render(<Chip tone="danger">SLA breached</Chip>);
    const chip = screen.getByText("SLA breached");
    expect(chip.closest("[data-tone]")).toHaveAttribute("data-tone", "danger");
  });

  it("drops the fill when plain, keeping the tone in the dot and text", () => {
    render(
      <Chip tone="agg" dot plain>
        Rawabi
      </Chip>,
    );
    const chip = screen.getByText("Rawabi").closest("[data-tone]")!;
    expect(chip).toHaveClass("text-agg-fg");
    expect(chip.className).not.toMatch(/bg-agg-soft/);
  });
});
