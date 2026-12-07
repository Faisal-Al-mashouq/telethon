import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { INSTALL_CONFIRM_SECONDS } from "@/data/listing";
import type { DemoData } from "@/data/state";
import type { Incident } from "@/data/types";
import {
  MIN,
  T0,
  customerSide,
  novaApproved,
  novaFixed,
  novaInReview,
} from "@/features/incidents/__tests__/world";
import { renderIn } from "@/test/render";
import { ListingNote } from "./ListingNote";

const FIX_AT = T0 + 20 * MIN;
const SIMULATED = "Install confirmation is simulated in this demo.";

function note(
  { d, incident }: { d: DemoData; incident: Incident },
  now: number,
  locale: "en" | "ar" = "en",
) {
  return renderIn(
    locale,
    <ListingNote data={d} kase={d.cases[incident.caseIds[0]]} now={now} />,
  );
}

describe("ListingNote", () => {
  it("says nothing until an approval pauses a listing", () => {
    expect(note(novaInReview(3), T0).container).toBeEmptyDOMElement();
  });

  it("says nothing for a case that pauses no listing", () => {
    expect(note(customerSide(), T0 + 5 * MIN).container).toBeEmptyDOMElement();
  });

  it("names the product the approval paused, and since when", () => {
    note(novaApproved(3), T0 + 5 * MIN);
    expect(screen.getByText("Nova 5G Unlimited eSIM")).toBeInTheDocument();
    expect(screen.getByText("Paused on Soob since 11:02")).toBeInTheDocument();
    expect(screen.queryByText(SIMULATED)).not.toBeInTheDocument();
  });

  it("stays paused after the fix until an install confirms it", () => {
    note(novaFixed(3), FIX_AT + 5000);
    expect(
      screen.getByText(
        "Fix posted 11:20. Still paused until the first install confirms it.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(SIMULATED)).toBeInTheDocument();
  });

  it("says when it went back on sale, and that the confirmation is simulated", () => {
    note(novaFixed(3), FIX_AT + INSTALL_CONFIRM_SECONDS * 1000);
    expect(
      screen.getByText(
        "On sale again since 11:20. One install confirmed the fix.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(SIMULATED)).toBeInTheDocument();
  });

  it("reads in Arabic", () => {
    note(novaApproved(3), T0 + 5 * MIN, "ar");
    expect(
      screen.getByText("نوفا 5G بلا حدود (شريحة إلكترونية)"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("موقوف مؤقتًا على صوب منذ 11:02"),
    ).toBeInTheDocument();
  });
});
