import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Chip } from "./Chip";

describe("Chip", () => {
  it("renders its label with the requested tone", () => {
    render(<Chip tone="danger">SLA breached</Chip>);
    const chip = screen.getByText("SLA breached");
    expect(chip.closest("[data-tone]")).toHaveAttribute("data-tone", "danger");
  });
});
