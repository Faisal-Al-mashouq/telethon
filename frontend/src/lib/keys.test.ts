import { describe, expect, it } from "vitest";
import { isTypingTarget, shortcutKey } from "./keys";

describe("isTypingTarget", () => {
  it("is true for fields a person types into", () => {
    for (const tag of ["input", "textarea", "select"]) {
      expect(isTypingTarget(document.createElement(tag))).toBe(true);
    }
    const editable = document.createElement("div");
    editable.contentEditable = "true";
    // jsdom doesn't derive isContentEditable from the attribute.
    Object.defineProperty(editable, "isContentEditable", { value: true });
    expect(isTypingTarget(editable)).toBe(true);
  });

  it("is false for anything else", () => {
    expect(isTypingTarget(document.createElement("button"))).toBe(false);
    expect(isTypingTarget(window)).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
  });
});

describe("shortcutKey", () => {
  it("reads a letter by key position, so it works on an Arabic layout", () => {
    expect(
      shortcutKey(new KeyboardEvent("keydown", { key: "ي", code: "KeyD" })),
    ).toBe("d");
    expect(
      shortcutKey(new KeyboardEvent("keydown", { key: "D", code: "KeyD" })),
    ).toBe("d");
  });

  it("falls back to the key itself for non-letters", () => {
    expect(
      shortcutKey(
        new KeyboardEvent("keydown", { key: "Escape", code: "Escape" }),
      ),
    ).toBe("escape");
  });
});
