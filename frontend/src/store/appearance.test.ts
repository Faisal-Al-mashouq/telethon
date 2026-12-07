import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { APPEARANCE_KEY, DEFAULT_APPEARANCE } from "@/lib/appearance";
import { useAppearance } from "./appearance";

const root = document.documentElement;

beforeEach(() => useAppearance.setState({ ...DEFAULT_APPEARANCE }));
afterEach(() => {
  for (const n of ["data-theme", "data-scheme-light", "data-scheme-dark"])
    root.removeAttribute(n);
});

describe("useAppearance", () => {
  it("loads the saved choices from this device", () => {
    window.localStorage.setItem(
      APPEARANCE_KEY,
      JSON.stringify({ theme: "light", dark: "ocean" }),
    );
    useAppearance.getState().load();
    expect(useAppearance.getState()).toMatchObject({
      theme: "light",
      dark: "ocean",
      light: DEFAULT_APPEARANCE.light,
    });
  });

  it("applies and saves a change straight away", () => {
    useAppearance.getState().update({ dark: "grove" });
    expect(root.getAttribute("data-scheme-dark")).toBe("grove");
    expect(
      JSON.parse(window.localStorage.getItem(APPEARANCE_KEY) ?? "{}"),
    ).toMatchObject({ dark: "grove" });
  });

  it("resets to the defaults", () => {
    useAppearance.getState().update({ theme: "dark", light: "iris" });
    useAppearance.getState().reset();
    expect(useAppearance.getState()).toMatchObject(DEFAULT_APPEARANCE);
    expect(root.hasAttribute("data-theme")).toBe(false);
    expect(root.getAttribute("data-scheme-light")).toBe("relay");
  });
});
