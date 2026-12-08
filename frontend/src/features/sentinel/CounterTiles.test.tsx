import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { fullDemoSnapshot, openingSnapshot } from "@/test/sentinelFixture";
import { CounterTiles } from "./CounterTiles";
import type { SentinelSnapshot } from "./types";

const tiles = (s: SentinelSnapshot) => (
  <CounterTiles
    metrics={s.metrics}
    counters={s.counters}
    assumptions={s.assumptions}
  />
);

function value(label: string) {
  const term = screen.getByText(label, { selector: "dt" });
  return term.parentElement!.querySelector("dd")!.textContent;
}

describe("CounterTiles", () => {
  it("shows the six headline numbers in order", () => {
    renderIn("en", tiles(fullDemoSnapshot));
    const terms = screen.getAllByRole("term").map((t) => t.textContent);
    expect(terms).toEqual([
      "Detection latency",
      "Customers affected",
      "Customer contacts",
      "Tickets",
      "Contacts avoided",
      "Value protected",
    ]);
    expect(value("Detection latency")).toBe("0.4 s");
    expect(value("Customers affected")).toBe("761");
    expect(value("Customer contacts")).toBe("0");
    expect(value("Tickets")).toBe("0");
    expect(value("Contacts avoided")).toBe("751");
    expect(value("Value protected")).toBe("SAR 8,261");
  });

  it("states the SAR assumption and the provisional window", () => {
    renderIn("en", tiles(fullDemoSnapshot));
    expect(
      screen.getByText("Assumes SAR 11 per avoided contact"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Provisional, 24 h window still open"),
    ).toBeInTheDocument();
  });

  it("keeps each hint inside the definition list as a description", () => {
    renderIn("en", tiles(fullDemoSnapshot));
    const hint = screen.getByText("Assumes SAR 11 per avoided contact");
    expect(hint.tagName).toBe("DD");
    expect(document.querySelector("dl p")).toBeNull();
  });

  it("shows a dash, never NaN, for a metric with no data yet", () => {
    renderIn("en", tiles(openingSnapshot));
    expect(value("Detection latency")).toBe("–");
    expect(document.body.textContent).not.toMatch(/NaN/);
  });

  it("adds the auto-fix and false-positive rates once they exist", () => {
    renderIn("en", tiles(fullDemoSnapshot));
    expect(
      screen.getByText("Auto-fix success 100% · False positives 0%"),
    ).toBeInTheDocument();
  });

  it("hides each rate while it is absent", () => {
    renderIn("en", tiles(openingSnapshot));
    expect(screen.queryByText(/Auto-fix success/)).not.toBeInTheDocument();
    expect(screen.queryByText(/False positives/)).not.toBeInTheDocument();
  });

  it("reads in Arabic", () => {
    renderIn("ar", tiles(fullDemoSnapshot));
    const list = screen.getByRole("region", { name: "أرقام الحارس الرئيسية" });
    expect(within(list).getByText("سرعة الرصد")).toBeInTheDocument();
    expect(within(list).getByText("0.4 ث")).toBeInTheDocument();
    expect(within(list).getByText("اليوم · مباشر")).toBeInTheDocument();
  });

  it("says the tiles are today's live figures, apart from any history", () => {
    renderIn("en", tiles(openingSnapshot));
    const list = screen.getByRole("region", {
      name: "Sentinel headline numbers",
    });
    expect(within(list).getByText("Today · live")).toBeInTheDocument();
  });
});
