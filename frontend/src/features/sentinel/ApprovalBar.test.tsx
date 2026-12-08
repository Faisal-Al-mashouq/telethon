import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderIn } from "@/test/render";
import { esimIncident, esimRunning } from "@/test/sentinelFixture";
import { ApprovalBar } from "./ApprovalBar";

describe("ApprovalBar", () => {
  it("puts the approve button next to every reason it needs a person", async () => {
    const onApprove = vi.fn();
    renderIn(
      "en",
      <ApprovalBar
        incident={esimIncident}
        busy={false}
        onApprove={onApprove}
      />,
    );
    const bar = screen.getByRole("group", { name: "Needs your approval" });
    expect(
      within(bar).getByText("312 customers is over the 200 cap"),
    ).toBeInTheDocument();
    expect(
      within(bar).getByText("Runs on Nova Mobile's systems"),
    ).toBeInTheDocument();
    await userEvent.click(
      within(bar).getByRole("button", {
        name: "Approve and fix 312 customers",
      }),
    );
    expect(onApprove).toHaveBeenCalledWith("inc_002");
  });

  it("disables the button while the approval is on its way", () => {
    renderIn(
      "en",
      <ApprovalBar incident={esimIncident} busy onApprove={() => {}} />,
    );
    const approve = screen.getByRole("button", {
      name: "Approve and fix 312 customers",
    });
    expect(approve).toBeDisabled();
    expect(approve).toHaveTextContent("Approving…");
  });

  it("renders nothing once the plan is approved", () => {
    const { container } = renderIn(
      "en",
      <ApprovalBar incident={esimRunning} busy={false} onApprove={() => {}} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("reads in Arabic", () => {
    renderIn(
      "ar",
      <ApprovalBar incident={esimIncident} busy={false} onApprove={() => {}} />,
    );
    expect(
      screen.getByRole("group", { name: "بانتظار موافقتك" }),
    ).toBeInTheDocument();
  });
});
