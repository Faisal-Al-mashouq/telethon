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

  it("never reads as 100% below a full value, and the fill matches", () => {
    const { container } = renderIn("en", <ConfidenceMeter value={0.996} />);
    const meter = screen.getByRole("meter", { name: "AI confidence" });
    expect(meter).toHaveAttribute("aria-valuenow", "99");
    expect(meter).toHaveAttribute("aria-valuetext", "99%");
    expect(screen.getByText("99%")).toBeInTheDocument();
    expect(
      container.querySelector<HTMLElement>("[role=meter] > div")!.style.width,
    ).toBe("99%");
  });

  it("calls anything under 60% low", () => {
    expect(confidenceLevel(0.31)).toBe("low");
    expect(confidenceLevel(0.58)).toBe("low");
    expect(confidenceLevel(0.7)).toBe("medium");
    expect(confidenceLevel(0.92)).toBe("high");
  });
});
