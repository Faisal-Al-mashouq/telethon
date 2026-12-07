import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { AggregatorScore } from "@/data/selectors";
import { renderIn } from "@/test/render";
import { AggregatorTable } from "./AggregatorTable";

const rows: AggregatorScore[] = [
  {
    aggregatorId: "nova",
    openCases: 2,
    avgFixMinutes: 96,
    slaBreaches: 1,
    repeatIssues: 2,
    closedCases: 30,
  },
  {
    aggregatorId: "rawabi",
    openCases: 1,
    avgFixMinutes: 212,
    slaBreaches: 3,
    repeatIssues: 1,
    closedCases: 17,
  },
  {
    aggregatorId: "sahab",
    openCases: 0,
    avgFixMinutes: 455,
    slaBreaches: 4,
    repeatIssues: 2,
    closedCases: 11,
  },
];

const rowNames = () =>
  screen.getAllByRole("rowheader").map((h) => h.textContent?.trim() ?? "");

function cell(aggregator: string, column: string) {
  const headers = screen.getAllByRole("columnheader");
  const index = headers.findIndex((h) => h.textContent?.includes(column));
  const row = screen
    .getAllByRole("row")
    .find((r) => r.textContent?.includes(aggregator))!;
  return row.querySelectorAll("th, td")[index];
}

describe("AggregatorTable", () => {
  it("lists aggregators with most SLA breaches first", () => {
    renderIn("en", <AggregatorTable rows={rows} />);
    expect(rowNames()).toEqual([
      "Sahab Telecom",
      "Rawabi Connect",
      "Nova Mobile",
    ]);
    expect(
      screen.getByRole("columnheader", { name: /SLA breaches/ }),
    ).toHaveAttribute("aria-sort", "descending");
  });

  it("shows each aggregator's numbers, SLA target and agent connection", () => {
    renderIn("en", <AggregatorTable rows={rows} />);
    expect(cell("Nova", "Avg time to fix")).toHaveTextContent("1h 36m");
    expect(cell("Nova", "SLA target")).toHaveTextContent("4h");
    expect(cell("Nova", "AI agent")).toHaveTextContent("Connected over MCP");
    expect(cell("Sahab", "AI agent")).toHaveTextContent("Not connected");
    expect(cell("Rawabi", "Closed")).toHaveTextContent("17");
  });

  it("marks the weakest value in each column, and ties", () => {
    renderIn("en", <AggregatorTable rows={rows} />);
    expect(cell("Sahab", "SLA breaches")).toHaveAttribute("data-worst");
    expect(cell("Sahab", "SLA breaches")).toHaveTextContent("weakest");
    expect(cell("Rawabi", "SLA breaches")).not.toHaveAttribute("data-worst");
    expect(cell("Nova", "Repeat issues")).toHaveAttribute("data-worst");
    expect(cell("Sahab", "Repeat issues")).toHaveAttribute("data-worst");
    expect(cell("Nova", "Open cases")).toHaveAttribute("data-worst");
    expect(cell("Rawabi", "Closed")).not.toHaveAttribute("data-worst");
  });

  it("re-sorts by a column and flips direction on a second click", async () => {
    renderIn("en", <AggregatorTable rows={rows} />);
    const open = screen.getByRole("button", { name: /Open cases/ });
    await userEvent.click(open);
    expect(rowNames()).toEqual([
      "Nova Mobile",
      "Rawabi Connect",
      "Sahab Telecom",
    ]);
    expect(
      screen.getByRole("columnheader", { name: /Open cases/ }),
    ).toHaveAttribute("aria-sort", "descending");
    await userEvent.click(open);
    expect(rowNames()[0]).toBe("Sahab Telecom");
    expect(
      screen.getByRole("columnheader", { name: /Open cases/ }),
    ).toHaveAttribute("aria-sort", "ascending");
  });

  it("says when an average rests on too few closed cases", () => {
    renderIn(
      "en",
      <AggregatorTable rows={[{ ...rows[0], closedCases: 2 }, rows[1]]} />,
    );
    expect(cell("Nova", "Avg time to fix")).toHaveTextContent(
      "Not enough data",
    );
  });

  it("speaks Arabic", () => {
    renderIn("ar", <AggregatorTable rows={rows} />);
    expect(rowNames()[0]).toBe("سحاب للاتصالات");
    expect(
      screen.getByRole("columnheader", { name: /تجاوزات المهلة/ }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("متصل عبر MCP")).toHaveLength(1);
  });
});
