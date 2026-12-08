import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { esimIncident } from "@/test/sentinelFixture";
import { CohortTable } from "./CohortTable";

describe("CohortTable", () => {
  it("compares the incident's cohort with its siblings", () => {
    renderIn("en", <CohortTable rows={esimIncident.cohortComparison} />);
    const table = screen.getByRole("table", { name: "Cohort comparison" });
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(5);
    expect(rows[0]).toHaveAttribute("data-incident", "true");
    expect(within(rows[0]).getByText("This incident")).toBeInTheDocument();
    expect(within(rows[0]).getByText("1,733")).toBeInTheDocument();
    expect(within(rows[0]).getByText("312")).toBeInTheDocument();
    expect(within(rows[0]).getByText("18.0%")).toBeInTheDocument();
    expect(within(rows[1]).getAllByText("2.0%")).toHaveLength(2);
  });

  it("uses the backend's Arabic labels", () => {
    renderIn("ar", <CohortTable rows={esimIncident.cohortComparison} />);
    expect(
      screen.getByText("تفعيلات شرائح إلكترونية أخرى"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: "النسبة" }),
    ).toBeInTheDocument();
  });

  it("renders nothing without rows", () => {
    const { container } = renderIn("en", <CohortTable rows={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
