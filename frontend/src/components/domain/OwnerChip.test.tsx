import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { OwnerChip } from "./OwnerChip";

describe("OwnerChip", () => {
  it("names the aggregator when it owns the fault", () => {
    renderIn("en", <OwnerChip owner="aggregator" aggregatorId="nova" />);
    expect(screen.getByText("Nova Mobile")).toBeInTheDocument();
  });

  it("says Soob in Arabic", () => {
    renderIn("ar", <OwnerChip owner="soob" />);
    expect(screen.getByText("صوب")).toBeInTheDocument();
  });

  it("marks an unknown owner", () => {
    renderIn("en", <OwnerChip owner="unknown" />);
    expect(
      screen.getByText("Owner unknown").closest("[data-tone]"),
    ).toHaveAttribute("data-tone", "warning");
  });

  it("can sit in a list row as a plain dot and name, without a badge fill", () => {
    renderIn("en", <OwnerChip owner="soob" quiet />);
    const owner = screen.getByText("Soob").closest("[data-tone]");
    expect(owner).toHaveAttribute("data-tone", "accent");
    expect(owner!.className).not.toMatch(/bg-accent-soft/);
  });

  it("names the customer when the fault is on their side", () => {
    renderIn("en", <OwnerChip owner="customer" />);
    expect(screen.getByText("Customer").closest("[data-tone]")).toHaveAttribute(
      "data-tone",
      "neutral",
    );
  });

  it("says customer in Arabic", () => {
    renderIn("ar", <OwnerChip owner="customer" />);
    expect(screen.getByText("العميل")).toBeInTheDocument();
  });
});
