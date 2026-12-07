import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  approve,
  createInitialData,
  returnCase,
  tick,
  triggerScenario,
} from "@/data/engine";
import { renderIn } from "@/test/render";
import { ReturnedNote } from "./ReturnedNote";

const T0 = new Date(2026, 11, 7, 11, 0).getTime();
const REVIEW = T0 + 30_000;

function approved() {
  let d = triggerScenario(createInitialData(T0), 5, T0);
  const caseId = Object.values(d.cases).find((c) => c.openedAt === T0)!.id;
  d = approve(tick(d, REVIEW), caseId, "layla", REVIEW);
  return { d, caseId };
}

describe("ReturnedNote", () => {
  it("tells the reviewer who returned the case and why", () => {
    const { d, caseId } = approved();
    const after = returnCase(
      d,
      d.cases[caseId].aggregatorCaseId!,
      { by: "nova-ops", reason: "These profiles were released at 09:35." },
      REVIEW + 60_000,
    );
    renderIn("en", <ReturnedNote kase={after.cases[caseId]} />);
    const note = screen.getByRole("note");
    expect(note).toHaveTextContent("Returned by Nova support");
    expect(note).toHaveTextContent("These profiles were released at 09:35.");
    expect(note).toHaveTextContent(
      "Send it again with what they need, or change the owner.",
    );
  });

  it("shows nothing for a case no one returned", () => {
    const { d, caseId } = approved();
    const { container } = renderIn(
      "en",
      <ReturnedNote kase={d.cases[caseId]} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("shows nothing once the reviewer has sent it again", () => {
    const { d, caseId } = approved();
    let after = returnCase(
      d,
      d.cases[caseId].aggregatorCaseId!,
      { by: "nova-ops", reason: "Not ours." },
      REVIEW + 60_000,
    );
    after = approve(after, caseId, "layla", REVIEW + 120_000);
    const { container } = renderIn(
      "en",
      <ReturnedNote kase={after.cases[caseId]} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
