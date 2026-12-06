import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Kbd } from "./Kbd";

describe("Kbd", () => {
  it("marks up a key and stays left-to-right inside Arabic text", () => {
    render(<Kbd>A</Kbd>);
    const key = screen.getByText("A");
    expect(key.tagName).toBe("KBD");
    expect(key).toHaveAttribute("dir", "ltr");
  });
});
