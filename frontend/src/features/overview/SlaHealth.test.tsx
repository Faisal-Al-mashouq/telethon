import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { createInitialData } from "@/data/engine";
import { renderIn } from "@/test/render";
import { SlaHealth } from "./SlaHealth";
import { slaHealth, type SlaLane } from "./select";

const NOW = Date.UTC(2026, 11, 7, 9, 0);
const lanes = () => slaHealth(createInitialData(NOW), NOW);

describe("SlaHealth", () => {
  it("splits each lane by time left, summed up for screen readers", () => {
    renderIn("en", <SlaHealth lanes={lanes()} />);
    const region = screen.getByRole("region", { name: "SLA health" });
    const bars = within(region).getAllByRole("img");
    expect(bars.map((b) => b.getAttribute("aria-label"))).toEqual([
      "Waiting for your review: 2 on track, 3 under 2 hours left, 1 past SLA",
      "With aggregators: 0 on track, 1 under 2 hours left, 0 past SLA",
    ]);
  });

  it("sizes each part by its count, and draws nothing for an empty part", () => {
    renderIn("en", <SlaHealth lanes={lanes()} />);
    const review = document.querySelector('[data-lane="review"]')!;
    const parts = [...review.querySelectorAll<HTMLElement>("[data-band]")];
    expect(parts.map((p) => [p.dataset.band, p.style.flexGrow])).toEqual([
      ["onTrack", "2"],
      ["atRisk", "3"],
      ["past", "1"],
    ]);
    const owners = document.querySelector('[data-lane="owners"]')!;
    expect(
      [...owners.querySelectorAll<HTMLElement>("[data-band]")].map(
        (p) => p.dataset.band,
      ),
    ).toEqual(["atRisk"]);
  });

  it("shows each lane's total and a legend naming every band", () => {
    renderIn("en", <SlaHealth lanes={lanes()} />);
    const review = document.querySelector('[data-lane="review"]')!;
    expect(review).toHaveTextContent("Waiting for your review");
    expect(review).toHaveTextContent("6");
    const legend = screen.getByRole("list", { name: "SLA health" });
    expect(
      within(legend)
        .getAllByRole("listitem")
        .map((i) => i.textContent),
    ).toEqual(["On track", "Under 2 h left", "Past SLA"]);
  });

  it("says so when no open work has a clock running", () => {
    const empty: SlaLane[] = lanes().map((l) => ({
      ...l,
      counts: { onTrack: 0, atRisk: 0, past: 0 },
      total: 0,
    }));
    renderIn("en", <SlaHealth lanes={empty} />);
    expect(screen.getByText("Nothing open.")).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("speaks Arabic", () => {
    renderIn("ar", <SlaHealth lanes={lanes()} />);
    expect(
      screen.getByRole("region", { name: "الالتزام بالمهلة" }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("لدى المجمّعين").length).toBeGreaterThan(0);
  });
  it("sits on an opaque card, so small text never lies on the page gradient", () => {
    renderIn("en", <SlaHealth lanes={lanes()} />);
    expect(screen.getByRole("region", { name: "SLA health" })).toHaveClass(
      "bg-surface",
      "shadow-e1",
    );
  });
});
