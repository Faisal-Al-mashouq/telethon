import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { scenarios } from "@/data/scenarios";
import { renderIn } from "@/test/render";
import { TraceWaterfall } from "./TraceWaterfall";

describe("TraceWaterfall", () => {
  it("draws one row per span and highlights the failing one", () => {
    const trace = scenarios[5].evidence.trace;
    renderIn("en", <TraceWaterfall spans={trace} />);
    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(trace.length);
    const failing = rows.filter(
      (r) => r.getAttribute("data-status") === "error",
    );
    expect(failing).toHaveLength(1);
    expect(failing[0]).toHaveTextContent("Failing span");
    expect(failing[0]).toHaveTextContent("Aggregator");
  });

  it("keeps span names left-to-right inside Arabic", () => {
    renderIn("ar", <TraceWaterfall spans={scenarios[1].evidence.trace} />);
    expect(screen.getByRole("list")).toHaveAttribute("dir", "ltr");
  });

  it("labels the column headers in the reader's language", () => {
    renderIn("ar", <TraceWaterfall spans={scenarios[5].evidence.trace} />);
    expect(screen.getByText("المرحلة")).toBeInTheDocument();
    expect(screen.getByText("المدة")).toBeInTheDocument();
  });
});
