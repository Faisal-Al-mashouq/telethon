import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { stagedRelay } from "../stagedRelay";
import { ApproveStep } from "./ApproveStep";

const marks = { preparedAt: 0, spawnedAt: 20_000 };
const waiting = stagedRelay(marks, 30_000);
const approved = stagedRelay({ ...marks, approvedAt: 30_000 }, 31_000);

describe("ApproveStep", () => {
  it("puts the decision up with the A key cap and the customers it covers", () => {
    const { container } = renderIn(
      "en",
      <ApproveStep relay={waiting} armed={false} queued={false} />,
    );
    expect(screen.getByText("Approve and send")).toBeInTheDocument();
    expect(screen.getByText("A")).toBeInTheDocument();
    expect(screen.getByText("21 customers")).toBeInTheDocument();
    expect(screen.getByText("Nova Mobile")).toBeInTheDocument();
    expect(container.querySelector("[data-stamp]")).toBeNull();
  });

  it("asks for the second A once armed, and says when it waits for L1", () => {
    const { rerender } = renderIn(
      "en",
      <ApproveStep relay={waiting} armed queued={false} />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Press A again");
    rerender(<ApproveStep relay={waiting} armed={false} queued />);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Approving as soon as L1 finishes",
    );
  });

  it("stamps the approval with Layla's name", () => {
    const { container } = renderIn(
      "en",
      <ApproveStep relay={approved} armed={false} queued={false} />,
    );
    expect(container.querySelector("[data-stamp]")).toHaveTextContent(
      "Approved and sent · With Nova Mobile",
    );
    expect(screen.getByText(/Layla Al-Qahtani · /)).toBeInTheDocument();
    expect(screen.getByText("21 customers told")).toBeInTheDocument();
  });

  it("reads in Arabic with Arabic plurals", () => {
    renderIn(
      "ar",
      <ApproveStep relay={waiting} armed={false} queued={false} />,
    );
    expect(screen.getByText("وافق وأرسل")).toBeInTheDocument();
    expect(screen.getByText("21 عميلًا")).toBeInTheDocument();
    expect(screen.getByText("موافقة واحدة")).toBeInTheDocument();
  });
});
