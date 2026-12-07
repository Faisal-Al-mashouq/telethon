import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { StageChip } from "./StageChip";

describe("StageChip", () => {
  it("names the stage with a tone that matches it", () => {
    renderIn("en", <StageChip stage="fixed" />);
    const chip = screen.getByText("Fixed").closest("[data-tone]");
    expect(chip).toHaveAttribute("data-tone", "success");
  });

  it("flags work waiting on a reviewer", () => {
    renderIn("ar", <StageChip stage="review" />);
    const chip = screen.getByText("بانتظار المراجعة").closest("[data-tone]");
    expect(chip).toHaveAttribute("data-tone", "warning");
  });

  it("marks a rejection as danger", () => {
    renderIn("en", <StageChip stage="rejected" />);
    expect(screen.getByText("Rejected").closest("[data-tone]")).toHaveAttribute(
      "data-tone",
      "danger",
    );
  });
});
