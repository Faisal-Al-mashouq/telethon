import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { createInitialData } from "@/data/engine";
import { renderIn } from "@/test/render";
import { OwnerSplit } from "./OwnerSplit";
import { ownerSplit } from "./select";

const NOW = Date.UTC(2026, 11, 7, 9, 0);
const shares = () => ownerSplit(createInitialData(NOW), NOW);

describe("OwnerSplit", () => {
  it("shows each owner's share of the open cases, Customer included", () => {
    renderIn("en", <OwnerSplit shares={shares()} />);
    const region = screen.getByRole("region", { name: "Where open cases sit" });
    const meters = within(region).getAllByRole("meter");
    expect(meters.map((m) => m.getAttribute("aria-label"))).toEqual([
      "Soob: 2 of 9",
      "Aggregators: 5 of 9",
      "Customer: 1 of 9",
      "Owner unknown: 1 of 9",
    ]);
    expect(meters[1]).toHaveAttribute("aria-valuenow", "5");
    expect(meters[1]).toHaveAttribute("aria-valuemax", "9");
    expect(region).toHaveTextContent("9 open cases");
  });

  it("names the aggregators behind their share", () => {
    renderIn("en", <OwnerSplit shares={shares()} />);
    expect(screen.getByText(/Rawabi Connect/)).toHaveTextContent(
      "Rawabi Connect 3",
    );
    expect(screen.getByText(/Sahab Telecom/)).toHaveTextContent(
      "Sahab Telecom 2",
    );
  });

  it("marks the split as L1's call where a reviewer hasn't approved it", () => {
    renderIn("en", <OwnerSplit shares={shares()} />);
    expect(
      screen.getByRole("img", { name: "Written by AI" }),
    ).toBeInTheDocument();
  });

  it("says so when no case is open", () => {
    renderIn(
      "en",
      <OwnerSplit
        shares={shares().map((s) => ({ ...s, count: 0, aggregators: [] }))}
      />,
    );
    expect(screen.queryByRole("meter")).not.toBeInTheDocument();
    expect(
      screen.getByText("No open cases with an owner yet."),
    ).toBeInTheDocument();
  });

  it("calls the customer العميل in Arabic", () => {
    renderIn("ar", <OwnerSplit shares={shares()} />);
    expect(
      screen.getByRole("meter", { name: "العميل: 1 من 9" }),
    ).toBeInTheDocument();
  });
  it("sits on an opaque card, so small text never lies on the page gradient", () => {
    renderIn("en", <OwnerSplit shares={shares()} />);
    expect(
      screen.getByRole("region", { name: "Where open cases sit" }),
    ).toHaveClass("bg-surface", "shadow-e1");
  });
});
