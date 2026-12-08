import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderIn } from "@/test/render";
import {
  T,
  esimIncident,
  paymentIncident,
  playbooks,
  silentIncident,
} from "@/test/sentinelFixture";
import { IncidentDetail } from "./IncidentDetail";
import type { SentinelIncident } from "./types";

function view(incident: SentinelIncident, onApprove = vi.fn()) {
  return (
    <IncidentDetail
      incident={incident}
      playbooks={playbooks}
      busy={false}
      onApprove={onApprove}
      now={T + 2000}
    />
  );
}

describe("IncidentDetail", () => {
  it("heads the incident with its owner, size, confidence and status", () => {
    renderIn("en", view(esimIncident));
    const header = screen.getByRole("banner");
    expect(within(header).getByRole("heading", { level: 2 })).toHaveTextContent(
      esimIncident.title.en,
    );
    expect(within(header).getByText("Nova Mobile")).toBeInTheDocument();
    expect(within(header).getByText("312 customers")).toBeInTheDocument();
    expect(within(header).getByText("Open")).toBeInTheDocument();
    expect(
      within(header).getByRole("meter", { name: "AI confidence" }),
    ).toHaveAttribute("aria-valuenow", "90");
    expect(
      within(header).getByText("Attribution confidence"),
    ).toBeInTheDocument();
    expect(
      within(header).getByText("Detected 0.4 s after it became detectable"),
    ).toBeInTheDocument();
    expect(within(header).getByText(/^Affected since/)).toBeInTheDocument();
    expect(
      within(header).getByText("5m before the first failure"),
    ).toBeInTheDocument();
  });

  it("puts the only approve button in the header, on the first screen", async () => {
    const onApprove = vi.fn();
    renderIn("en", view(esimIncident, onApprove));
    const header = screen.getByRole("banner");
    expect(
      screen.getAllByRole("button", { name: /^Approve and fix/ }),
    ).toHaveLength(1);
    await userEvent.click(
      within(header).getByRole("button", {
        name: "Approve and fix 312 customers",
      }),
    );
    expect(onApprove).toHaveBeenCalledWith("inc_002");
  });

  it("shows the evidence panels and approves from the header", async () => {
    const onApprove = vi.fn();
    renderIn("en", view(esimIncident, onApprove));
    expect(
      screen.getByRole("heading", { name: "Where the fault is" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Linked change" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("table", { name: "Cohort comparison" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Customer messages" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Evidence" })).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Approve and fix 312 customers" }),
    );
    expect(onApprove).toHaveBeenCalledWith("inc_002");
  });

  it("adds the silent-failure card for SIL-01 only", () => {
    const { rerender } = renderIn("en", view(silentIncident));
    expect(
      screen.getByRole("region", { name: "Silent failure" }),
    ).toBeInTheDocument();
    rerender(view(paymentIncident));
    expect(
      screen.queryByRole("region", { name: "Silent failure" }),
    ).not.toBeInTheDocument();
  });

  it("reads in Arabic", () => {
    renderIn("ar", view(esimIncident));
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(
      esimIncident.title.ar,
    );
    expect(screen.getAllByText("نوفا موبايل").length).toBeGreaterThan(0);
    expect(screen.getByText("وين العطل")).toBeInTheDocument();
    expect(screen.getByText("ثقة التحديد")).toBeInTheDocument();
  });
});
