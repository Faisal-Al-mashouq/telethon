import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  approve,
  createInitialData,
  editVerdict,
  tick,
  triggerScenario,
} from "@/data/engine";
import { renderIn } from "@/test/render";
import { EvidencePack } from "./EvidencePack";
import { evidencePack } from "./select";

const T0 = new Date(2026, 11, 7, 11, 0).getTime();
const REVIEW = T0 + 30_000;

function packFor(scenario: 3 | 5) {
  let d = triggerScenario(createInitialData(T0), scenario, T0);
  const caseId = Object.values(d.cases).find((c) => c.openedAt === T0)!.id;
  d = tick(d, REVIEW);
  if (scenario === 3)
    d = editVerdict(
      d,
      caseId,
      { owner: "aggregator", aggregatorId: "nova" },
      "majed",
      REVIEW,
    );
  d = approve(d, caseId, "layla", REVIEW);
  return evidencePack(d, d.aggregatorCases[d.cases[caseId].aggregatorCaseId!]);
}

describe("EvidencePack", () => {
  it("shows Soob's AI diagnosis with its confidence and who approved it", () => {
    renderIn("en", <EvidencePack pack={packFor(5)} />);
    const pack = screen.getByRole("region", { name: "Evidence pack" });
    expect(
      within(pack).getByRole("img", { name: "Written by AI, 92% confidence" }),
    ).toBeInTheDocument();
    expect(pack).toHaveTextContent("SM-DP+");
    expect(pack).toHaveTextContent("Approved by");
    expect(pack).toHaveTextContent("Layla Al-Qahtani");
    expect(pack).toHaveTextContent("Customers affected");
  });

  it("includes the failing trace and their own log lines, but no Soob-internal links", () => {
    renderIn("en", <EvidencePack pack={packFor(5)} />);
    expect(screen.getByText("nova.get_esim_status")).toBeInTheDocument();
    expect(screen.getAllByText(/nova-api/).length).toBeGreaterThan(0);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("sets their orders against the other aggregators' total, with no names", () => {
    renderIn("en", <EvidencePack pack={packFor(5)} />);
    const block = screen.getByRole("group", {
      name: "Compared with the other operators",
    });
    expect(block).toHaveTextContent(
      "eSIM profiles released in the last 3 hours",
    );
    expect(block).toHaveTextContent("Your orders");
    expect(block).toHaveTextContent("0 of 23");
    expect(block).toHaveTextContent("Other operators on Soob");
    expect(block).toHaveTextContent("61 of 63");
    expect(block).not.toHaveTextContent(/Rawabi|Sahab/);
  });

  it("leaves the comparison out when the scenario has none", () => {
    renderIn("en", <EvidencePack pack={packFor(3)} />);
    expect(
      screen.queryByRole("group", {
        name: "Compared with the other operators",
      }),
    ).not.toBeInTheDocument();
  });

  it("warns when the AI was unsure and a reviewer confirmed the owner", () => {
    renderIn("en", <EvidencePack pack={packFor(3)} />);
    expect(screen.getByRole("note")).toHaveTextContent(
      "Low confidence. Soob's AI was unsure",
    );
    expect(
      screen.getByText("Owner confirmed by Majed Al-Otaibi at Soob"),
    ).toBeInTheDocument();
  });

  it("formats the customer count", () => {
    renderIn(
      "en",
      <EvidencePack pack={{ ...packFor(5), customerCount: 128_450 }} />,
    );
    expect(screen.getByText("128,450")).toBeInTheDocument();
  });

  it("reads in Arabic", () => {
    renderIn("ar", <EvidencePack pack={packFor(5)} />);
    expect(
      screen.getByRole("region", { name: "حزمة الأدلة" }),
    ).toHaveTextContent("ليلى القحطاني");
  });

  it("labels the confidence as L1's original once a person edited the verdict", () => {
    renderIn("en", <EvidencePack pack={packFor(3)} />);
    const pack = screen.getByRole("region", { name: "Evidence pack" });
    expect(
      within(pack).getByText("L1's original confidence"),
    ).toBeInTheDocument();
  });

  it("wraps a long unbroken description instead of scrolling the page", () => {
    const pack = packFor(5);
    const url = "https://example.com/" + "a".repeat(200);
    pack.verdict = { ...pack.verdict, description: { en: url, ar: url } };
    renderIn("en", <EvidencePack pack={pack} />);
    expect(screen.getByText(url)).toHaveClass("wrap-anywhere");
  });
});
