import { describe, expect, it } from "vitest";
import { dirOf, isLocale, otherLocale, swapLocaleInPath } from "./config";

describe("locale config", () => {
  it("accepts only en and ar", () => {
    expect(isLocale("en")).toBe(true);
    expect(isLocale("ar")).toBe(true);
    expect(isLocale("fr")).toBe(false);
  });

  it("knows Arabic is right-to-left", () => {
    expect(dirOf("ar")).toBe("rtl");
    expect(dirOf("en")).toBe("ltr");
    expect(otherLocale("ar")).toBe("en");
  });

  it("swaps the locale segment and keeps the rest of the path", () => {
    expect(swapLocaleInPath("/en/console/CR-24811", "ar")).toBe(
      "/ar/console/CR-24811",
    );
    expect(swapLocaleInPath("/ar", "en")).toBe("/en");
    expect(swapLocaleInPath("/", "ar")).toBe("/ar");
  });
});
