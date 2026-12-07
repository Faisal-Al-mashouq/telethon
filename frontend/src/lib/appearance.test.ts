import { afterEach, describe, expect, it } from "vitest";
import {
  APPEARANCE_KEY,
  appearanceInitScript,
  applyAppearance,
  DEFAULT_APPEARANCE,
  parseAppearance,
  schemes,
} from "./appearance";

const root = document.documentElement;
const attrs = () =>
  Object.fromEntries(
    [
      "data-theme",
      "data-scheme-light",
      "data-scheme-dark",
      "data-glass",
      "data-density",
    ].map((n) => [n, root.getAttribute(n)]),
  );

afterEach(() => {
  for (const n of Object.keys(attrs())) root.removeAttribute(n);
});

describe("parseAppearance", () => {
  it("falls back to the defaults for missing or broken input", () => {
    expect(parseAppearance(null)).toEqual(DEFAULT_APPEARANCE);
    expect(parseAppearance("{not json")).toEqual(DEFAULT_APPEARANCE);
    expect(parseAppearance("42")).toEqual(DEFAULT_APPEARANCE);
  });

  it("keeps each valid choice and drops each unknown one on its own", () => {
    const raw = JSON.stringify({
      theme: "dark",
      light: "ocean",
      dark: "no-such-scheme",
      glass: "solid",
      density: "tiny",
    });
    expect(parseAppearance(raw)).toEqual({
      ...DEFAULT_APPEARANCE,
      theme: "dark",
      light: "ocean",
      glass: "solid",
    });
  });
});

describe("applyAppearance", () => {
  it("writes every choice onto the root element", () => {
    applyAppearance(root, {
      theme: "light",
      light: "grove",
      dark: "iris",
      glass: "solid",
      density: "compact",
    });
    expect(attrs()).toEqual({
      "data-theme": "light",
      "data-scheme-light": "grove",
      "data-scheme-dark": "iris",
      "data-glass": "solid",
      "data-density": "compact",
    });
  });

  it("leaves the theme to the system when set to system", () => {
    root.setAttribute("data-theme", "dark");
    applyAppearance(root, DEFAULT_APPEARANCE);
    expect(root.hasAttribute("data-theme")).toBe(false);
    expect(root.getAttribute("data-scheme-light")).toBe("relay");
  });
});

describe("appearanceInitScript", () => {
  const run = () => new Function(appearanceInitScript)();

  it("applies the saved choices before React loads, the same way applyAppearance does", () => {
    const saved = {
      theme: "dark",
      light: "ember",
      dark: "teal",
      glass: "solid",
      density: "compact",
    } as const;
    window.localStorage.setItem(APPEARANCE_KEY, JSON.stringify(saved));
    run();
    const fromScript = attrs();
    for (const n of Object.keys(fromScript)) root.removeAttribute(n);
    applyAppearance(root, saved);
    expect(fromScript).toEqual(attrs());
  });

  it("applies the defaults when nothing valid is saved", () => {
    window.localStorage.setItem(APPEARANCE_KEY, "{oops");
    run();
    expect(attrs()).toEqual({
      "data-theme": null,
      "data-scheme-light": "relay",
      "data-scheme-dark": "relay",
      "data-glass": "glass",
      "data-density": "comfortable",
    });
  });
});

describe("schemes", () => {
  it("offers ten schemes with the default first", () => {
    expect(schemes).toHaveLength(10);
    expect(schemes[0].id).toBe(DEFAULT_APPEARANCE.light);
    expect(new Set(schemes.map((s) => s.id)).size).toBe(10);
  });
});
