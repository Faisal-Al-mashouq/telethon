import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RelayMark } from "./RelayMark";

describe("RelayMark", () => {
  it("is decorative and mirrors in RTL", () => {
    const { container } = render(<RelayMark />);
    const svg = container.querySelector("svg")!;
    expect(svg).toHaveAttribute("aria-hidden");
    expect(svg.getAttribute("class")).toContain("rtl:-scale-x-100");
  });
});
