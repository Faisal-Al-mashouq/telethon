import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { IncidentStatusChip } from "./IncidentStatusChip";

describe("IncidentStatusChip", () => {
  it.each([
    ["open", "Open", "warning"],
    ["mitigating", "Fixing", "accent"],
    ["resolved", "Fixed", "success"],
  ] as const)("shows %s as %s", (status, text, tone) => {
    renderIn("en", <IncidentStatusChip status={status} />);
    expect(screen.getByText(text).closest("[data-tone]")).toHaveAttribute(
      "data-tone",
      tone,
    );
  });

  it("speaks Arabic", () => {
    renderIn("ar", <IncidentStatusChip status="mitigating" />);
    expect(screen.getByText("قيد الإصلاح")).toBeInTheDocument();
  });
});
