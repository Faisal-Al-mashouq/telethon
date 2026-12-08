import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { esimIncident, paymentIncident } from "@/test/sentinelFixture";
import { Triangulation } from "./Triangulation";
import type { SentinelIncident } from "./types";

const view = (i: SentinelIncident) => (
  <Triangulation
    triangulation={i.triangulation}
    basis={i.basis}
    owner={i.owner}
    ownerAggregatorId={i.ownerAggregatorId}
    confidence={i.confidence}
  />
);

describe("Triangulation", () => {
  it("compares cell, cohort and line, and marks the one that decided", () => {
    renderIn("en", view(esimIncident));
    const cell = screen.getByRole("group", { name: "Cell" });
    const cohort = screen.getByRole("group", { name: "Cohort" });
    const line = screen.getByRole("group", { name: "Line" });
    expect(within(cell).getByText("Normal")).toBeInTheDocument();
    expect(
      within(cell).getByText("Worst cell at 1.3× its neighbours (alert at 2×)"),
    ).toBeInTheDocument();
    expect(within(cohort).getByText("High")).toBeInTheDocument();
    expect(
      within(cohort).getByText("18.0% vs 2.0% baseline (n = 1,733)"),
    ).toBeInTheDocument();
    expect(within(cohort).getByText("z = 47.6")).toBeInTheDocument();
    expect(cohort).toHaveAttribute("data-decided", "true");
    expect(cell).not.toHaveAttribute("data-decided");
    expect(
      within(line).getByText("0 of 312 failing on one line only"),
    ).toBeInTheDocument();
  });

  it("names the decision-table row that fired and the owner it gives", () => {
    renderIn("en", view(esimIncident));
    const decision = screen.getByRole("group", { name: "Decision" });
    expect(within(decision).getByText("Row 2")).toBeInTheDocument();
    expect(within(decision).getByText("Nova Mobile")).toBeInTheDocument();
    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(6);
    expect(rows[1]).toHaveAttribute("aria-current", "true");
    expect(rows[0]).not.toHaveAttribute("aria-current");
  });

  it("marks the attribution as AI output with its confidence", () => {
    renderIn("en", view(esimIncident));
    expect(
      screen.getByRole("img", { name: "Written by AI, 90% confidence" }),
    ).toBeInTheDocument();
  });

  it("says when a journey has no radio step", () => {
    renderIn("en", view(paymentIncident));
    const cell = screen.getByRole("group", { name: "Cell" });
    expect(within(cell).getByText("Not applicable")).toBeInTheDocument();
    expect(
      within(cell).getByText("No radio step in this journey"),
    ).toBeInTheDocument();
  });

  it("mirrors the arrow in Arabic", () => {
    renderIn("ar", view(esimIncident));
    expect(screen.getByText("الصف 2")).toBeInTheDocument();
    expect(document.querySelector("svg.rtl\\:rotate-180")).not.toBeNull();
  });
});
