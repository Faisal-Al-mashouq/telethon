import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nav, resetNav } from "@/test/navigation";
import { renderIn } from "@/test/render";
import { LocaleToggle } from "./LocaleToggle";

vi.mock("next/navigation", async () =>
  (await import("@/test/navigation")).navigationMock(),
);
beforeEach(resetNav);

describe("LocaleToggle", () => {
  it("links to the same screen in Arabic, keeping the query", () => {
    nav.pathname = "/en/console";
    nav.search = "case=CR-24811";
    renderIn("en", <LocaleToggle />);
    const link = screen.getByRole("link", { name: "Switch to Arabic" });
    expect(link).toHaveAttribute("href", "/ar/console?case=CR-24811");
    expect(link).toHaveTextContent("العربية");
    expect(link).toHaveAttribute("lang", "ar");
  });

  it("links back to English from Arabic", () => {
    nav.pathname = "/ar/aggregator/AC-1037";
    renderIn("ar", <LocaleToggle />);
    expect(screen.getByRole("link")).toHaveAttribute(
      "href",
      "/en/aggregator/AC-1037",
    );
  });
});
