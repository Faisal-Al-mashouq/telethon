import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { INSTALL_CONFIRM_SECONDS } from "@/data/listing";
import { renderIn } from "@/test/render";
import { StorefrontCard } from "./StorefrontCard";
import {
  MIN,
  T0,
  customerSide,
  novaApproved,
  novaFixed,
  novaInReview,
} from "./__tests__/world";

const FIX_AT = T0 + 20 * MIN;
const REOPENED_AT = FIX_AT + INSTALL_CONFIRM_SECONDS * 1000;
const SIMULATED = "The install confirmation is simulated in this demo.";

function card(name = "Storefront") {
  return screen.getByRole("region", { name });
}

/** The time shown against one change, e.g. "Paused" → "11:02". */
function changeTime(label: string) {
  return within(card()).getByText(label, { selector: "dt" }).nextElementSibling;
}

describe("StorefrontCard", () => {
  it("shows nothing while the product is still on sale", () => {
    const { d, incident } = novaInReview(22);
    const { container } = renderIn(
      "en",
      <StorefrontCard data={d} incident={incident} now={T0} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("shows nothing for an incident that pauses no listing", () => {
    const { d, incident } = customerSide();
    const { container } = renderIn(
      "en",
      <StorefrontCard data={d} incident={incident} now={T0 + 5 * MIN} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("shows the paused listing the way a shopper meets it", () => {
    const { d, incident } = novaApproved(22);
    renderIn(
      "en",
      <StorefrontCard data={d} incident={incident} now={T0 + 5 * MIN} />,
    );
    const region = within(card());
    expect(region.getByText("Nova 5G Unlimited eSIM")).toBeInTheDocument();
    expect(region.getByText("From Nova Mobile")).toBeInTheDocument();
    expect(card().querySelector("[data-tone]")).toHaveTextContent("Paused");
    expect(changeTime("Paused")).toHaveTextContent("11:02");
    expect(
      region.getByText(
        /Shoppers are shown other aggregators' plans meanwhile\./,
      ),
    ).toBeInTheDocument();
    expect(region.queryByText("Fix posted")).not.toBeInTheDocument();
    expect(region.queryByText(SIMULATED)).not.toBeInTheDocument();
  });

  it("keeps verifying after the fix is posted, and says the confirmation is simulated", () => {
    const { d, incident } = novaFixed(22);
    renderIn(
      "en",
      <StorefrontCard data={d} incident={incident} now={FIX_AT + 5000} />,
    );
    const region = within(card());
    expect(card().querySelector("[data-tone]")).toHaveTextContent("Verifying");
    expect(changeTime("Paused")).toHaveTextContent("11:02");
    expect(changeTime("Fix posted")).toHaveTextContent("11:20");
    expect(
      region.getByText(
        "Nova Mobile posted a fix. It stays paused until the first install confirms it.",
      ),
    ).toBeInTheDocument();
    expect(region.queryByText("On sale again")).not.toBeInTheDocument();
    expect(region.getByText(SIMULATED)).toBeInTheDocument();
  });

  it("puts it back on sale once an install confirms the fix", () => {
    const { d, incident } = novaFixed(22);
    renderIn(
      "en",
      <StorefrontCard data={d} incident={incident} now={REOPENED_AT} />,
    );
    const region = within(card());
    expect(card().querySelector("[data-tone]")).toHaveTextContent("On sale");
    expect(changeTime("On sale again")).toHaveTextContent("11:20");
    expect(
      region.getByText(
        "One install confirmed the fix. Shoppers can buy it again.",
      ),
    ).toBeInTheDocument();
    expect(region.getByText(SIMULATED)).toBeInTheDocument();
  });

  it("reads in Arabic", () => {
    const { d, incident } = novaApproved(22);
    renderIn(
      "ar",
      <StorefrontCard data={d} incident={incident} now={T0 + 5 * MIN} />,
    );
    const region = within(card("واجهة المتجر"));
    expect(
      region.getByText("نوفا 5G بلا حدود (شريحة إلكترونية)"),
    ).toBeInTheDocument();
    expect(region.getByText("من المجمّع نوفا موبايل")).toBeInTheDocument();
    expect(card("واجهة المتجر").querySelector("[data-tone]")).toHaveTextContent(
      "موقوف مؤقتًا",
    );
    expect(
      region.getByText(/باقات المجمّعين الآخرين في هذه الأثناء/),
    ).toBeInTheDocument();
  });
});
