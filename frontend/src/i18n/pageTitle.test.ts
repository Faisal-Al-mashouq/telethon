import { describe, expect, it } from "vitest";
import { pageTitle } from "./pageTitle";

const params = (lang: string) => ({ params: Promise.resolve({ lang }) });

describe("pageTitle", () => {
  it("titles a page in the route's language", async () => {
    expect(await pageTitle("chat")(params("ar"))).toEqual({
      title: "محادثة الدعم",
    });
    expect(await pageTitle("chat")(params("en"))).toEqual({
      title: "Support chat",
    });
  });

  it("has a title in both languages for every page", async () => {
    const pages = [
      "console",
      "incidents",
      "incident",
      "aggregator",
      "aggregatorCase",
      "mcp",
      "scorecard",
      "chat",
      "overview",
      "agents",
    ] as const;
    for (const page of pages) {
      const en = await pageTitle(page)(params("en"));
      const ar = await pageTitle(page)(params("ar"));
      expect(en.title).not.toMatch(/^pageTitle\./);
      expect(ar.title).not.toMatch(/^pageTitle\./);
      expect(ar.title).not.toBe(en.title);
    }
  });

  it("falls back to English for an unknown language", async () => {
    expect(await pageTitle("scorecard")(params("fr"))).toEqual({
      title: "Scorecard",
    });
  });
});
