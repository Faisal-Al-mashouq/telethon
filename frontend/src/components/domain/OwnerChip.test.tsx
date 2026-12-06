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
});
