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
});
