import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderIn } from "@/test/render";
import { fullDemoSnapshot } from "@/test/sentinelFixture";
import { IncidentList } from "./IncidentList";

const incidents = fullDemoSnapshot.incidents;

describe("IncidentList", () => {
  it("shows each incident as a pressable card with its owner, size and status", () => {
    renderIn(
      "en",
      <IncidentList
        incidents={incidents}
        selectedId="inc_002"
        onSelect={() => {}}
      />,
    );
    const list = screen.getByRole("list", { name: "Incidents Sentinel found" });
    const cards = within(list).getAllByRole("button");
    expect(cards).toHaveLength(3);
    const esim = screen.getByRole("button", { name: /Galaxy A56 5G/ });
    expect(esim).toHaveAttribute("aria-pressed", "true");
    expect(within(esim).getByText("Nova Mobile")).toBeInTheDocument();
    expect(within(esim).getByText("312 customers")).toBeInTheDocument();
    expect(
      within(esim).getByText("Fixed · 3 with a person"),
    ).toBeInTheDocument();
    expect(within(esim).getByText("Detected in 0.4 s")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /route B/ })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("selects an incident on click", async () => {
    const onSelect = vi.fn();
    renderIn("en", <IncidentList incidents={incidents} onSelect={onSelect} />);
    await userEvent.click(screen.getByRole("button", { name: /route B/ }));
    expect(onSelect).toHaveBeenCalledWith("inc_001");
  });

  it("counts incidents in the heading, in Arabic", () => {
    renderIn("ar", <IncidentList incidents={incidents} onSelect={() => {}} />);
    expect(screen.getByText("3 حوادث")).toBeInTheDocument();
  });

  it("renders nothing without incidents", () => {
    const { container } = renderIn(
      "en",
      <IncidentList incidents={[]} onSelect={() => {}} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
