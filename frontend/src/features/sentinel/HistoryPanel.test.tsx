import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { HistoryPanel, PastIncidentRow } from "./HistoryPanel";
import { PAST_INCIDENTS } from "./history";

const now = Date.UTC(2026, 11, 8, 9, 0);

function stat(label: string) {
  const term = screen.getByText(label, { selector: "dt" });
  return term.parentElement!.querySelector("dd")!.textContent;
}

function table() {
  return screen.getByRole("table", {
    name: "Incidents Sentinel caught in the last 7 days, newest first",
  });
}

describe("HistoryPanel", () => {
  it("titles itself as the last seven days and marks the data as sample", () => {
    renderIn("en", <HistoryPanel now={now} costPerContactSar={11} />);
    expect(
      screen.getByRole("heading", {
        name: "Caught and fixed earlier · last 7 days",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("Sample")).toHaveAttribute(
      "title",
      "Seeded 7-day history, not this demo's live state. Never added to today's tiles.",
    );
  });

  it("shows the seven-day totals", () => {
    renderIn("en", <HistoryPanel now={now} costPerContactSar={11} />);
    expect(stat("Incidents")).toBe("8");
    expect(stat("Customers affected")).toBe("210");
    expect(stat("Fixed and verified")).toBe("204");
    expect(stat("To a person")).toBe("6");
    expect(stat("Median detection")).toBe("0.5 s");
    expect(stat("Value protected")).toBe("SAR 2,167");
    expect(
      screen.getByText(
        "Plus 143 single pre-cases fixed on their own: 353 customers found in all. Value assumes SAR 11 per avoided contact.",
      ),
    ).toBeInTheDocument();
  });

  it("follows the configured cost per contact", () => {
    renderIn("en", <HistoryPanel now={now} costPerContactSar={6.59} />);
    expect(stat("Value protected")).toBe("SAR 1,298");
  });

  it("lists the eight incidents newest first, with day words, never clock times", () => {
    renderIn("en", <HistoryPanel now={now} costPerContactSar={11} />);
    const rows = within(table()).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(8);
    expect(rows[0]).toHaveTextContent("Yesterday");
    expect(rows[7]).toHaveTextContent("7 days ago");
    for (const row of rows) expect(row.textContent).not.toMatch(/\d\d:\d\d/);
  });

  it("draws the customers-found trend, oldest first", () => {
    renderIn("en", <HistoryPanel now={now} costPerContactSar={11} />);
    expect(
      screen.getByRole("img", {
        name: "Customers found per day, oldest first: 33, 32, 55, 11, 36, 108, 78",
      }),
    ).toBeInTheDocument();
  });

  it("has a compact variant for the Incidents page that links to Sentinel", () => {
    renderIn(
      "en",
      <HistoryPanel now={now} costPerContactSar={11} variant="compact" />,
    );
    expect(
      screen.getByRole("heading", { name: "Found by Sentinel · last 7 days" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open Sentinel" })).toHaveAttribute(
      "href",
      "/en/sentinel",
    );
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(within(table()).getAllByRole("row")).toHaveLength(9);
  });

  it("reads in Arabic", () => {
    renderIn("ar", <HistoryPanel now={now} costPerContactSar={11} />);
    expect(
      screen.getByRole("heading", {
        name: "لقطها وصلّحها قبل اليوم · آخر 7 أيام",
      }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("أمس")).toHaveLength(2);
    expect(screen.getAllByText("قبل يومين")).toHaveLength(2);
    expect(screen.getByText("قبل 7 أيام")).toBeInTheDocument();
    expect(screen.getAllByText("تلقائي")).toHaveLength(2);
  });
});

function renderRow(id: string, locale: "en" | "ar" = "en") {
  const incident = PAST_INCIDENTS.find((i) => i.id === id)!;
  return renderIn(
    locale,
    <table>
      <tbody>
        <PastIncidentRow incident={incident} costPerContactSar={11} />
      </tbody>
    </table>,
  );
}

describe("PastIncidentRow", () => {
  it("shows who owned it, the cohort, the split, the fix time and who approved", () => {
    renderRow("SEN-1207-0041");
    const row = screen.getByRole("row");
    expect(row).toHaveTextContent(
      "Orders completed on Rawabi Postpaid 175, but lines not provisioned",
    );
    expect(row).toHaveTextContent("Rawabi Connect");
    expect(row).toHaveTextContent("RWB-POST-175");
    expect(row).toHaveTextContent("46");
    expect(row).toHaveTextContent("45 verified");
    expect(row).toHaveTextContent("1 to a person");
    expect(row).toHaveTextContent("12m");
    expect(row).toHaveTextContent("Majed");
    // (45 verified − 2 contacts before the fix) × SAR 11
    expect(row).toHaveTextContent("SAR 473");
  });

  it("says Auto for Soob's own fixes and hides an empty to-a-person count", () => {
    renderRow("SEN-1207-0038");
    const row = screen.getByRole("row");
    expect(row).toHaveTextContent("Auto");
    expect(row).toHaveTextContent("Soob");
    expect(row).not.toHaveTextContent("to a person");
  });

  it("keeps the cohort's Latin tokens left to right in Arabic", () => {
    renderRow("SEN-1206-0033", "ar");
    const cohort = screen.getByText("iPhone 16 · iOS 26.6 · SM-DP+ pool A");
    expect(cohort.tagName).toBe("BDI");
    expect(cohort).toHaveAttribute("dir", "ltr");
    expect(screen.getByRole("row")).toHaveTextContent("ليلى");
  });
});
