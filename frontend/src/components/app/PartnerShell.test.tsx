import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nav, resetNav } from "@/test/navigation";
import { renderIn } from "@/test/render";
import { PartnerShell } from "./PartnerShell";

vi.mock("next/navigation", async () =>
  (await import("@/test/navigation")).navigationMock(),
);
beforeEach(resetNav);

describe("PartnerShell", () => {
  it("brands the portal as the aggregator's view, with its own navigation", () => {
    nav.pathname = "/en/nova/mcp";
    renderIn("en", <PartnerShell>x</PartnerShell>);
    expect(screen.getByText("Nova Mobile")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "MCP agent" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(
      screen.getByRole("link", { name: "Switch to Arabic" }),
    ).toBeInTheDocument();
  });

  it("lives at Nova's own address, apart from Soob's screens", () => {
    nav.pathname = "/en/nova";
    renderIn("en", <PartnerShell>x</PartnerShell>);
    expect(screen.getByRole("link", { name: "Cases" })).toHaveAttribute(
      "href",
      "/en/nova",
    );
    expect(screen.getByRole("link", { name: "MCP agent" })).toHaveAttribute(
      "href",
      "/en/nova/mcp",
    );
  });
});
