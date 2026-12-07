import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { OwnerStatus } from "./OwnerStatus";
import {
  MIN,
  T0,
  customerSide,
  novaApproved,
  novaFixed,
  novaInReview,
  rejected,
  unknownOwner,
} from "./__tests__/world";

describe("OwnerStatus", () => {
  it("says nothing has left Soob until a reviewer approves", () => {
    const { d, incident } = novaInReview(22);
    renderIn("en", <OwnerStatus data={d} incident={incident} now={T0} />);
    expect(screen.getByText("Waiting for L2 approval")).toBeInTheDocument();
    expect(screen.getByText(/Nothing has left Soob/)).toBeInTheDocument();
    expect(
      screen.getByText("Nova Mobile then has 4 h to post a fix."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("runs the owner's clock once sent, with reminders and a portal link", () => {
    const { d, incident } = novaApproved(22);
    renderIn(
      "en",
      <OwnerStatus data={d} incident={incident} now={T0 + 2 * MIN} />,
    );
    expect(screen.getByText("Nova Mobile")).toBeInTheDocument();
    expect(screen.getByText("New")).toBeInTheDocument();
    expect(screen.getByText("4h 0m left")).toBeInTheDocument();
    expect(screen.getByText("0 of 3 sent")).toBeInTheDocument();
    expect(
      screen.getByText("Nova Assist works this case over MCP"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Open in portal/ }),
    ).toHaveAttribute(
      "href",
      `/en/aggregator/cases/${incident.aggregatorCaseId}`,
    );
    expect(
      screen.getByRole("link", { name: /Open in portal/ }).querySelector("svg"),
    ).toHaveClass("lucide-arrow-right");
  });

  it("stops the clock when the fix is posted", () => {
    const { d, incident } = novaFixed(22);
    renderIn(
      "en",
      <OwnerStatus data={d} incident={incident} now={T0 + 60 * MIN} />,
    );
    expect(screen.getByText("Stopped after 18m")).toBeInTheDocument();
    expect(screen.getByText("Fixed")).toBeInTheDocument();
  });

  it("asks for an owner when L1 couldn't tell", () => {
    const { d, incident } = unknownOwner();
    renderIn("en", <OwnerStatus data={d} incident={incident} now={T0} />);
    expect(screen.getByText("No owner yet")).toBeInTheDocument();
  });

  it("says nothing was sent after a rejection", () => {
    const { d, incident } = rejected();
    renderIn("ar", <OwnerStatus data={d} incident={incident} now={T0} />);
    expect(screen.getByText("لم يُرسل")).toBeInTheDocument();
  });

  it("hands the fix to the customers when it's on their side", () => {
    const { d, incident } = customerSide();
    renderIn("en", <OwnerStatus data={d} incident={incident} now={T0} />);
    expect(screen.getByText("The customer fixes it")).toBeInTheDocument();
    expect(
      screen.getByText(/Customers got the steps to fix it/),
    ).toBeInTheDocument();
  });
});
