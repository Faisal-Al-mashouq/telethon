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
    expect(review).toHaveTextContent("5");
    expect(screen.getByRole("main")).toHaveTextContent("body");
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
});
