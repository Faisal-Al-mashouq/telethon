import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AgentGlyph } from "./AgentGlyph";

describe("AgentGlyph", () => {
  it("draws a different, decorative icon for each layer", () => {
    const icons = (["l0", "l1", "l2"] as const).map((a) => {
      const { container, unmount } = render(<AgentGlyph agent={a} />);
      const glyph = container.firstElementChild!;
      expect(glyph).toHaveAttribute("aria-hidden", "true");
      expect(glyph).toHaveAttribute("data-agent", a);
      const svg = glyph.querySelector("svg")!.getAttribute("class");
      unmount();
      return svg;
    });
    expect(new Set(icons).size).toBe(3);
  });

  it("comes in a larger size for the page header", () => {
    const { container } = render(<AgentGlyph agent="l1" size="lg" />);
    expect(container.firstElementChild).toHaveClass("size-11");
  });
});
