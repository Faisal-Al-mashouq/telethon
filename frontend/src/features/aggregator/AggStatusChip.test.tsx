import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { AggStatusChip } from "./AggStatusChip";

describe("AggStatusChip", () => {
  it("names the status and colours it by how far along the fix is", () => {
    renderIn("en", <AggStatusChip status="fixing" />);
    const chip = screen.getByText("Fixing").closest("[data-tone]");
    expect(chip).toHaveAttribute("data-tone", "warning");
  });

  it("marks fixed cases as success, in Arabic too", () => {
    renderIn("ar", <AggStatusChip status="fixed" />);
    expect(
      screen.getByText("تم الإصلاح").closest("[data-tone]"),
    ).toHaveAttribute("data-tone", "success");
  });
});
