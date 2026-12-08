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
      within(bar).getByText("312 customers: over the 200 cap"),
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

  it("keeps the button focusable but inert while the approval is on its way", async () => {
    const onApprove = vi.fn();
    renderIn(
      "en",
      <ApprovalBar incident={esimIncident} busy onApprove={onApprove} />,
    );
    const approve = screen.getByRole("button", { name: "Approving…" });
    expect(approve).not.toBeDisabled();
    expect(approve).toHaveAttribute("aria-disabled", "true");
    expect(approve).toHaveTextContent("Approving…");
    await userEvent.click(approve);
    expect(onApprove).not.toHaveBeenCalled();
  });

  it("moves keyboard focus to the Fix panel once the approval lands", () => {
    const fixPanel = (
      <h3 id="sentinel-fix" tabIndex={-1}>
        Fix
      </h3>
    );
    const { rerender } = renderIn(
      "en",
      <>
        <ApprovalBar incident={esimIncident} busy onApprove={() => {}} />
        {fixPanel}
      </>,
    );
    screen.getByRole("button", { name: "Approving…" }).focus();
    rerender(
      <>
        <ApprovalBar incident={esimRunning} busy={false} onApprove={() => {}} />
        {fixPanel}
      </>,
    );
    expect(document.activeElement).toBe(
      screen.getByRole("heading", { name: "Fix" }),
    );
  });

  it("hands focus to the Fix panel without scrolling the counter tiles away", () => {
    const fixPanel = (
      <h3 id="sentinel-fix" tabIndex={-1}>
        Fix
      </h3>
    );
    const { rerender } = renderIn(
      "en",
      <>
        <ApprovalBar incident={esimIncident} busy onApprove={() => {}} />
        {fixPanel}
      </>,
    );
    screen.getByRole("button", { name: "Approving…" }).focus();
    const heading = screen.getByRole("heading", { name: "Fix" });
    const focus = vi.spyOn(heading, "focus");
    rerender(
      <>
        <ApprovalBar incident={esimRunning} busy={false} onApprove={() => {}} />
        {fixPanel}
      </>,
    );
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
  });

  it("leaves focus alone when it wasn't on the approval", () => {
    const { rerender } = renderIn(
      "en",
      <>
        <ApprovalBar
          incident={esimIncident}
          busy={false}
          onApprove={() => {}}
        />
        <h3 id="sentinel-fix" tabIndex={-1}>
          Fix
        </h3>
      </>,
    );
    rerender(
      <>
        <ApprovalBar incident={esimRunning} busy={false} onApprove={() => {}} />
        <h3 id="sentinel-fix" tabIndex={-1}>
          Fix
        </h3>
      </>,
    );
    expect(document.activeElement).toBe(document.body);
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
    expect(
      screen.getByText("312 عميلًا، أكثر من الحد (200)"),
    ).toBeInTheDocument();
  });
});
