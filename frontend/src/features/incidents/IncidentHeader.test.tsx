import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { IncidentHeader } from "./IncidentHeader";
import { MIN, T0, novaFixed, seeded } from "./__tests__/world";

describe("IncidentHeader", () => {
  it("names the incident and says how many customers and who owns it", () => {
    const d = seeded();
    renderIn(
      "en",
      <IncidentHeader data={d} incident={d.incidents["INC-0409"]} now={T0} />,
    );
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Activation stuck at provisioning",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("INC-0409")).toBeInTheDocument();
    expect(screen.getByText("3 customers")).toBeInTheDocument();
    expect(screen.getByText("Rawabi Connect")).toBeInTheDocument();
    expect(screen.getByText("Needs review")).toBeInTheDocument();
    expect(screen.getByText("Review due")).toBeInTheDocument();
  });

  it("links back to the lead case in the console and to the list", () => {
    const d = seeded();
    renderIn(
      "ar",
      <IncidentHeader data={d} incident={d.incidents["INC-0409"]} now={T0} />,
    );
    expect(
      screen.getByRole("link", { name: /فتح في وحدة المراجعة/ }),
    ).toHaveAttribute("href", "/ar/console?case=CR-24818");
    // Same-tab link: an arrow that points along the reading direction, not the external-link box.
    const icon = screen
      .getByRole("link", { name: /فتح في وحدة المراجعة/ })
      .querySelector("svg");
    expect(icon).toHaveClass("lucide-arrow-right", "rtl:-scale-x-100");
    expect(screen.getByRole("link", { name: /كل الحوادث/ })).toHaveAttribute(
      "href",
      "/ar/incidents",
    );
  });

  it("shows the owner's clock stopped once the fix is in", () => {
    const { d, incident } = novaFixed(22);
    renderIn(
      "en",
      <IncidentHeader data={d} incident={incident} now={T0 + 40 * MIN} />,
    );
    expect(screen.getByText("22 customers")).toBeInTheDocument();
    expect(screen.getByText("Owner fix due")).toBeInTheDocument();
    expect(screen.getByText("Stopped after 18m")).toBeInTheDocument();
    expect(screen.queryByText("Review due")).not.toBeInTheDocument();
  });
});
