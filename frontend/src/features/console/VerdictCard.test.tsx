import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { createInitialData } from "@/data/engine";
import { renderIn } from "@/test/render";
import { VerdictCard } from "./VerdictCard";

const d = createInitialData(new Date(2026, 11, 7, 11, 0).getTime());

describe("VerdictCard", () => {
  it("shows the owner, the AI tag with confidence and L1's explanation", () => {
    renderIn("en", <VerdictCard kase={d.cases["CR-24818"]} />);
    expect(
      screen.getByRole("heading", { name: "L1 verdict" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: /Written by AI, \d+% confidence/ }),
    ).toBeInTheDocument();
    expect(screen.getByText("Rawabi Connect")).toBeInTheDocument();
  });

  it("asks a human to decide when the owner is unknown", () => {
    renderIn("en", <VerdictCard kase={d.cases["CR-24829"]} />);
    expect(
      screen.getByText("L1 couldn't tell who owns this"),
    ).toBeInTheDocument();
    expect(screen.getByText("Owner unknown")).toBeInTheDocument();
  });

  it("warns when confidence is low", () => {
    renderIn("en", <VerdictCard kase={d.cases["CR-24814"]} />);
    expect(
      screen.getByText("L1 is unsure. Check the evidence before approving."),
    ).toBeInTheDocument();
  });

  it("credits the person who edited the verdict", () => {
    renderIn(
      "ar",
      <VerdictCard
        kase={{ ...d.cases["CR-24811"], verdictEditedBy: "majed" }}
      />,
    );
    expect(screen.getByText("عدّل الحكم: ماجد العتيبي")).toBeInTheDocument();
  });

  it("marks the AI's confidence as its original call once a person edits the verdict", () => {
    const { rerender } = renderIn(
      "en",
      <VerdictCard kase={d.cases["CR-24811"]} />,
    );
    expect(
      screen.queryByText("L1's original confidence"),
    ).not.toBeInTheDocument();
    rerender(
      <VerdictCard
        kase={{ ...d.cases["CR-24811"], verdictEditedBy: "layla" }}
      />,
    );
    expect(screen.getByText("L1's original confidence")).toBeInTheDocument();
  });

  it("wraps a long unbroken explanation instead of scrolling the page", () => {
    const c = structuredClone(d.cases["CR-24818"]);
    const url = "https://example.com/" + "a".repeat(200);
    c.verdict.description = { en: url, ar: url };
    renderIn("en", <VerdictCard kase={c} />);
    expect(screen.getByText(url)).toHaveClass("wrap-anywhere");
  });
});
