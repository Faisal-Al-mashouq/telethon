import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { scenarios } from "@/data/scenarios";
import { renderIn } from "@/test/render";
import { OperatorComparison } from "./OperatorComparison";

const peers = scenarios[5].evidence.peers!;

describe("OperatorComparison", () => {
  it("shows how the same step went at every aggregator, the owner first", () => {
    renderIn("en", <OperatorComparison peers={peers} ownerId="nova" />);
    expect(
      screen.getByRole("heading", { name: "Across operators" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("eSIM profiles released in the last 3 hours"),
    ).toBeInTheDocument();
    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent("Nova Mobile");
    expect(rows[0]).toHaveTextContent("0 of 23");
    expect(rows[0]).toHaveAttribute("data-owner", "true");
    expect(rows[1]).toHaveTextContent("Rawabi Connect");
    expect(rows[1]).toHaveTextContent("27 of 28");
    expect(rows[1]).not.toHaveAttribute("data-owner");
    expect(within(rows[2]).getByText("34 of 35")).toBeInTheDocument();
  });

  it("reads in Arabic", () => {
    renderIn("ar", <OperatorComparison peers={peers} ownerId="nova" />);
    expect(screen.getAllByRole("listitem")[0]).toHaveTextContent("نوفا موبايل");
  });
});
