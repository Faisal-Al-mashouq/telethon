import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { esimIncident, silentIncident } from "@/test/sentinelFixture";
import { SilentFailureCard } from "./SilentFailureCard";

describe("SilentFailureCard", () => {
  it("spells out why these customers count as affected though none called", () => {
    renderIn("en", <SilentFailureCard incident={silentIncident} />);
    const card = screen.getByRole("region", { name: "Silent failure" });
    expect(card).toHaveTextContent("Data-XL on APN profile apn-v14");
    expect(card).toHaveTextContent("Bundle active and charged");
    expect(card).toHaveTextContent("Phone attached to the network");
    expect(card).toHaveTextContent("0 data sessions in 7 days");
    expect(card).toHaveTextContent("SAR 20 credit each for the lost days");
    expect(card).toHaveTextContent("412");
  });

  it("isolates the Latin plan and APN names in Arabic", () => {
    renderIn("ar", <SilentFailureCard incident={silentIncident} />);
    expect(
      screen.getByText("⁦Data-XL⁩ على ملف APN ⁦apn-v14⁩"),
    ).toBeInTheDocument();
  });

  it("shows nothing for other rules", () => {
    const { container } = renderIn(
      "en",
      <SilentFailureCard incident={esimIncident} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
