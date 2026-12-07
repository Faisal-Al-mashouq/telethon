import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { RelayTrack } from "./RelayTrack";

describe("RelayTrack", () => {
  it("marks the current hop for a case in review", () => {
    renderIn("en", <RelayTrack stage="review" />);
    expect(
      screen.getByRole("list", { name: "Case progress" }),
    ).toBeInTheDocument();
    expect(screen.getByText("L2").closest("li")).toHaveAttribute(
      "aria-current",
      "step",
    );
    expect(screen.getByText("L1").closest("li")).toHaveAttribute(
      "data-state",
      "done",
    );
  });

  it("marks every hop done once fixed", () => {
    renderIn("en", <RelayTrack stage="fixed" />);
    expect(screen.getByText("Owner").closest("li")).toHaveAttribute(
      "data-state",
      "done",
    );
  });

  it("rings the current hop: a circle for a level, a pill for the owner", () => {
    const { rerender } = renderIn("en", <RelayTrack stage="review" />);
    const mark = (label: string) => screen.getByText(label);
    expect(mark("L2")).toHaveAttribute("data-highlight", "circle");
    expect(mark("L2")).toHaveClass("rounded-full", "aspect-square");
    for (const other of ["L0", "L1", "Owner"])
      expect(mark(other)).not.toHaveAttribute("data-highlight");
    rerender(<RelayTrack stage="with_owner" />);
    expect(mark("Owner")).toHaveAttribute("data-highlight", "pill");
    expect(mark("Owner")).not.toHaveClass("aspect-square");
    expect(mark("L2")).not.toHaveAttribute("data-highlight");
  });

  it("highlights nothing once every hop is done", () => {
    renderIn("en", <RelayTrack stage="fixed" />);
    expect(
      screen.getByRole("list").querySelector("[data-highlight]"),
    ).toBeNull();
  });
});
