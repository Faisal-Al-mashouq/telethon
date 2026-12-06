import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { ConfidenceMeter, confidenceLevel } from "./ConfidenceMeter";

describe("ConfidenceMeter", () => {
  it("exposes the value as a meter", () => {
    renderIn("en", <ConfidenceMeter value={0.86} />);
    const meter = screen.getByRole("meter", { name: "AI confidence" });
    expect(meter).toHaveAttribute("aria-valuenow", "86");
    expect(screen.getByText("86%")).toBeInTheDocument();
  });

  it("calls anything under 60% low", () => {
    expect(confidenceLevel(0.31)).toBe("low");
    expect(confidenceLevel(0.58)).toBe("low");
    expect(confidenceLevel(0.7)).toBe("medium");
    expect(confidenceLevel(0.92)).toBe("high");
  });
});
