import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { createInitialData } from "@/data/engine";
import { renderIn } from "@/test/render";
import { CaseHeader } from "./CaseHeader";

const T0 = new Date(2026, 11, 7, 11, 0).getTime();
const d = createInitialData(T0);

describe("CaseHeader", () => {
  it("names the case and shows where it is, who has it and how long is left", () => {
    renderIn("en", <CaseHeader data={d} kase={d.cases["CR-24811"]} now={T0} />);
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: /Payment captured, no order created/,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("CR-24811")).toBeInTheDocument();
    expect(
      screen.getByRole("list", { name: "Case progress" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Assigned to Layla Al-Qahtani"),
    ).toBeInTheDocument();
    expect(screen.getByText(/via Voice/)).toBeInTheDocument();
    expect(screen.getByText(/left$/)).toBeInTheDocument();
  });

  it("labels an incident with its customer count", () => {
    renderIn("ar", <CaseHeader data={d} kase={d.cases["CR-24818"]} now={T0} />);
    expect(screen.getByText("INC-0409")).toBeInTheDocument();
    expect(screen.getByText("3 عملاء")).toBeInTheDocument();
  });

  it("flashes the customer count when the open case joins an incident", () => {
    const joined = d.cases["CR-24818"];
    const alone = { ...joined, incidentId: undefined };
    const { rerender } = renderIn(
      "en",
      <CaseHeader data={d} kase={alone} now={T0} />,
    );
    rerender(<CaseHeader data={d} kase={joined} now={T0} />);
    expect(screen.getByText("3 customers").closest("[data-tone]")).toHaveClass(
      "animate-flash",
    );
  });

  it("doesn't flash the count when a grouped case is opened", () => {
    renderIn("en", <CaseHeader data={d} kase={d.cases["CR-24818"]} now={T0} />);
    expect(
      screen.getByText("3 customers").closest("[data-tone]"),
    ).not.toHaveClass("animate-flash");
  });
});
