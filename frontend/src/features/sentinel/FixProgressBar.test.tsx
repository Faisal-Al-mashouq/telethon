import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { esimDone, esimRunning } from "@/test/sentinelFixture";
import { FixProgressBar } from "./FixProgressBar";

describe("FixProgressBar", () => {
  it("reports how many are done out of all", () => {
    renderIn("en", <FixProgressBar remediation={esimDone.remediation} />);
    const bar = screen.getByRole("progressbar", { name: "Fix progress" });
    expect(bar).toHaveAttribute("aria-valuenow", "312");
    expect(bar).toHaveAttribute("aria-valuemax", "312");
    expect(bar).toHaveAttribute(
      "aria-valuetext",
      "309 verified · 3 to a person",
    );
  });

  it("sizes each segment by its share, from the logical start", () => {
    renderIn("en", <FixProgressBar remediation={esimRunning.remediation} />);
    const verified = document.querySelector('[data-segment="verified"]');
    expect(verified).toHaveStyle({ width: `${(140 / 312) * 100}%` });
    expect(verified?.parentElement).toHaveClass("flex");
    expect(
      document.querySelector('[data-segment="escalated"]'),
    ).not.toBeInTheDocument();
  });
});
