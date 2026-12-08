import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { esimDone, esimRunning } from "@/test/sentinelFixture";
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

  it("says fixed, with the count left to a person, once every fix is out", () => {
    renderIn(
      "en",
      <IncidentStatusChip
        status={esimDone.status}
        remediation={esimDone.remediation}
      />,
    );
    expect(screen.queryByText("Fixing")).not.toBeInTheDocument();
    expect(
      screen.getByText("Fixed · 3 with a person").closest("[data-tone]"),
    ).toHaveAttribute("data-tone", "success");
  });

  it("says fixed with a person in Arabic too", () => {
    renderIn(
      "ar",
      <IncidentStatusChip
        status={esimDone.status}
        remediation={esimDone.remediation}
      />,
    );
    expect(screen.getByText("تم الإصلاح · 3 عند موظف")).toBeInTheDocument();
  });

  it("still says fixing while fixes are running", () => {
    renderIn(
      "en",
      <IncidentStatusChip
        status={esimRunning.status}
        remediation={esimRunning.remediation}
      />,
    );
    expect(screen.getByText("Fixing")).toBeInTheDocument();
  });
});
