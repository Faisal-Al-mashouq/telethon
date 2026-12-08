import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { SentinelOwnerChip } from "./SentinelOwnerChip";

describe("SentinelOwnerChip", () => {
  it("names the aggregator that owns the fault", () => {
    renderIn(
      "en",
      <SentinelOwnerChip owner="aggregator" aggregatorId="nova" />,
    );
    expect(screen.getByText("Nova Mobile")).toBeInTheDocument();
  });

  it("shows Soob in the accent colour", () => {
    renderIn("ar", <SentinelOwnerChip owner="soob" />);
    expect(screen.getByText("صوب").closest("[data-tone]")).toHaveAttribute(
      "data-tone",
      "accent",
    );
  });

  it("gives the operator network a neutral chip", () => {
    renderIn("en", <SentinelOwnerChip owner="operator" />);
    expect(
      screen.getByText("Operator network").closest("[data-tone]"),
    ).toHaveAttribute("data-tone", "neutral");
  });

  it("marks an unknown owner as a warning", () => {
    renderIn("en", <SentinelOwnerChip owner="unknown" />);
    expect(
      screen.getByText("Owner unknown").closest("[data-tone]"),
    ).toHaveAttribute("data-tone", "warning");
  });
});
