import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  approve,
  createInitialData,
  postFix,
  tick,
  triggerScenario,
} from "@/data/engine";
import type { DemoData } from "@/data/state";
import { renderIn } from "@/test/render";
import { FixedCases, OpenCases } from "./CaseTable";

const T0 = new Date(2026, 11, 7, 11, 0).getTime();
const MIN = 60_000;

function liveNovaCase(): { d: DemoData; acId: string } {
  let d = triggerScenario(createInitialData(T0), 5, T0);
  const caseId = Object.values(d.cases).find((c) => c.openedAt === T0)!.id;
  d = tick(d, T0 + MIN);
  d = approve(d, caseId, "layla", T0 + MIN);
  return { d, acId: d.cases[caseId].aggregatorCaseId! };
}

describe("OpenCases", () => {
  it("shows each open case with its timer, status, customers and reminders", () => {
    const { d, acId } = liveNovaCase();
    const later = tick(d, T0 + MIN + 150 * MIN);
    renderIn(
      "en",
      <OpenCases
        cases={[later.aggregatorCases[acId]]}
        now={T0 + MIN + 150 * MIN}
      />,
    );
    const table = screen.getByRole("table", { name: "Open cases" });
    const row = within(table).getAllByRole("row")[1];
    expect(row).toHaveTextContent(acId);
    expect(row).toHaveTextContent("eSIM");
    expect(row).toHaveTextContent("1 of 3");
    expect(row).toHaveTextContent("1h 30m left");
    expect(within(row).getByRole("link")).toHaveAttribute(
      "href",
      `/en/aggregator/cases/${acId}`,
    );
    expect(within(row).getByRole("progressbar")).toHaveAttribute(
      "data-risk",
      "warning",
    );
  });

  it("links to the Arabic case page in Arabic", () => {
    const { d, acId } = liveNovaCase();
    renderIn(
      "ar",
      <OpenCases cases={[d.aggregatorCases[acId]]} now={T0 + 2 * MIN} />,
    );
    expect(screen.getByRole("link")).toHaveAttribute(
      "href",
      `/ar/aggregator/cases/${acId}`,
    );
  });
});

describe("FixedCases", () => {
  it("shows how long each fix took, whether it was on time and who posted it", () => {
    const { d, acId } = liveNovaCase();
    const fixed = postFix(
      d,
      acId,
      { by: "nova-ops", note: "Released the profiles" },
      T0 + MIN + 74 * MIN,
    );
    renderIn(
      "en",
      <FixedCases
        cases={[fixed.aggregatorCases[acId]]}
        now={T0 + 3 * 60 * MIN}
      />,
    );
    const row = within(
      screen.getByRole("table", { name: "Recently fixed cases" }),
    ).getAllByRole("row")[1];
    expect(row).toHaveTextContent("Fixed in 1h 14m");
    expect(row).toHaveTextContent("On time");
    expect(row).toHaveTextContent("Nova support");
  });
});
