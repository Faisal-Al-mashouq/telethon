import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDemo } from "@/store/demo";
import { nav, resetNav } from "@/test/navigation";
import { renderIn } from "@/test/render";
import { StaffShell } from "./StaffShell";

vi.mock("next/navigation", async () =>
  (await import("@/test/navigation")).navigationMock(),
);
beforeEach(() => {
  resetNav();
  useDemo.getState().reset();
  useDemo.setState({ ready: true });
});

describe("StaffShell", () => {
  it("marks the current section and shows how many cases wait for review", () => {
    nav.pathname = "/en/console";
    renderIn("en", <StaffShell>body</StaffShell>);
    const review = screen.getByRole("link", { name: /Review/ });
    expect(review).toHaveAttribute("aria-current", "page");
    expect(review).toHaveTextContent("6");
    expect(screen.getByRole("main")).toHaveTextContent("body");
  });

  it("keeps the rail pinned while a long page scrolls", () => {
    renderIn("en", <StaffShell>x</StaffShell>);
    const rail = screen.getByRole("banner");
    // jsdom has no layout, so check the contract: the rail sticks to the top
    // and is one viewport tall, while the shell can grow past the viewport.
    expect(rail).toHaveClass("sticky", "top-2", "self-start");
    expect(rail.className).toMatch(/h-\[calc\(100dvh/);
    expect(rail.parentElement?.className).toMatch(/min-h-\[calc\(100dvh/);
  });

  it("stacks the rail above the page so its popovers aren't covered", () => {
    renderIn("en", <StaffShell>x</StaffShell>);
    // A sticky rail is its own stacking context; without a z-index of its
    // own, the page painted after it covers the Appearance popover.
    expect(screen.getByRole("banner")).toHaveClass("z-30");
  });

  it("always shows the language toggle", () => {
    renderIn("ar", <StaffShell>x</StaffShell>);
    expect(
      screen.getByRole("link", { name: "التبديل إلى الإنجليزية" }),
    ).toBeInTheDocument();
  });

  it("offers the appearance settings from the rail", () => {
    renderIn("en", <StaffShell>x</StaffShell>);
    expect(screen.getByRole("button", { name: "Appearance" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("marks Sentinel as the current section on its page, in Arabic", () => {
    nav.pathname = "/ar/sentinel";
    renderIn("ar", <StaffShell>x</StaffShell>);
    expect(screen.getByRole("link", { name: "الحارس" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("lists Overview first and Agents last in the rail", () => {
    nav.pathname = "/en/overview";
    renderIn("en", <StaffShell>x</StaffShell>);
    const links = screen
      .getAllByRole("link")
      .filter((a) => a.closest("nav"))
      .map((a) => [a.textContent?.replace(/\d+/g, ""), a.getAttribute("href")]);
    expect(links).toEqual([
      ["Overview", "/en/overview"],
      ["Review", "/en/console"],
      ["Incidents", "/en/incidents"],
      ["Sentinel", "/en/sentinel"],
      ["Scorecard", "/en/scorecard"],
      ["Agents", "/en/agents"],
    ]);
    expect(screen.getByRole("link", { name: "Overview" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });
});
