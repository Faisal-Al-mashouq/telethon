import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderIn } from "@/test/render";
import {
  esimDone,
  esimIncident,
  esimRunning,
  paymentIncident,
  playbooks,
  silentIncident,
} from "@/test/sentinelFixture";
import { RemediationPanel } from "./RemediationPanel";
import type { SentinelIncident } from "./types";

function view(
  incident: SentinelIncident,
  { busy = false, onApprove = vi.fn() } = {},
) {
  return (
    <RemediationPanel
      incident={incident}
      playbooks={playbooks}
      busy={busy}
      onApprove={onApprove}
    />
  );
}

describe("RemediationPanel", () => {
  it("asks for approval with every reason, naming the count on the button", async () => {
    const onApprove = vi.fn();
    renderIn("en", view(esimIncident, { onApprove }));
    expect(screen.getByText("Needs your approval")).toBeInTheDocument();
    expect(
      screen.getByText("312 customers: over the 200 cap"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Runs on Nova Mobile's systems"),
    ).toBeInTheDocument();
    const approve = screen.getByRole("button", {
      name: "Approve and fix 312 customers",
    });
    expect(approve).toHaveTextContent("Approve and fix 312");
    await userEvent.click(approve);
    expect(onApprove).toHaveBeenCalledTimes(1);
    expect(onApprove).toHaveBeenCalledWith("inc_002");
  });

  it("keeps the reasons but leaves the button to the header when asked", () => {
    renderIn(
      "en",
      <RemediationPanel
        incident={esimIncident}
        playbooks={playbooks}
        busy={false}
        onApprove={() => {}}
        approveAbove
      />,
    );
    expect(
      screen.getByText("312 customers: over the 200 cap"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^Approve and fix/ }),
    ).not.toBeInTheDocument();
  });

  it("marks the button busy while the approval is on its way", () => {
    renderIn("en", view(esimIncident, { busy: true }));
    const approve = screen.getByRole("button", { name: "Approving…" });
    expect(approve).toHaveAttribute("aria-disabled", "true");
    expect(approve).toHaveTextContent("Approving…");
  });

  it("can take focus on its heading once an approval lands", () => {
    renderIn("en", view(esimRunning));
    expect(screen.getByRole("heading", { name: "Fix" })).toHaveAttribute(
      "tabindex",
      "-1",
    );
  });

  it("lists the plan's playbooks with where they run", () => {
    renderIn("en", view(silentIncident));
    expect(screen.getByText("Push APN settings")).toBeInTheDocument();
    expect(screen.getByText("Issue a SAR 20 credit")).toBeInTheDocument();
    expect(
      screen.getByText("Includes a medium-risk action"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Includes a SAR 20 credit per customer"),
    ).toBeInTheDocument();
  });

  it("shows who approved and how the fix went", () => {
    renderIn("en", view(esimDone));
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByText("Layla Al-Qahtani")).toBeInTheDocument();
    expect(screen.getByText("309 verified")).toBeInTheDocument();
    expect(screen.getByText("3 to a person")).toBeInTheDocument();
    expect(screen.getByText("8 needed a second try")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      "312",
    );
  });

  it("credits Sentinel, not a person, for an automatic fix", () => {
    renderIn("en", view(paymentIncident));
    expect(screen.getByText("Sentinel (auto)")).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "Written by AI" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("sentinel")).not.toBeInTheDocument();
    expect(screen.getByText("37 verified")).toBeInTheDocument();
  });

  it("says it is fixing automatically before the auto-run starts", () => {
    renderIn(
      "ar",
      view({
        ...paymentIncident,
        status: "open",
        remediation: {
          ...paymentIncident.remediation,
          state: "auto_pending",
          pending: 37,
          verified: 0,
          startedAt: undefined,
          finishedAt: undefined,
        },
      }),
    );
    expect(screen.getByText("يُصلَح تلقائيًا")).toBeInTheDocument();
    expect(screen.getByText("الحارس (تلقائي)")).toBeInTheDocument();
  });

  it("explains a plan paused by a kill switch", () => {
    renderIn(
      "en",
      view({
        ...esimIncident,
        remediation: {
          ...esimIncident.remediation,
          state: "blocked_kill_switch",
        },
      }),
    );
    expect(
      screen.getByText(
        "Paused by a kill switch. Its customers moved to Needs a person.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
