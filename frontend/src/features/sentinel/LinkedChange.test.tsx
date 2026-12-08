import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { esimIncident, paymentIncident } from "@/test/sentinelFixture";
import { LinkedChange } from "./LinkedChange";

describe("LinkedChange", () => {
  it("shows the change, whose it is and how long before the first failure", () => {
    renderIn("en", <LinkedChange change={esimIncident.linkedChange} />);
    expect(screen.getByText("Config change")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Nova Mobile changed SM-DP+ profile template NM-ESIM-T17 → T18 for pool B",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Nova Mobile")).toBeInTheDocument();
    expect(screen.getByText("5m before the first failure")).toBeInTheDocument();
    expect(screen.getByText(/^Changed at \d\d:\d\d$/)).toBeInTheDocument();
  });

  it("never shows the internal change id", () => {
    renderIn("en", <LinkedChange change={esimIncident.linkedChange} />);
    expect(document.body.textContent).not.toContain("chg_");
  });

  it("shows a deploy by Soob in Arabic", () => {
    renderIn("ar", <LinkedChange change={paymentIncident.linkedChange} />);
    expect(screen.getByText("نشر إصدار")).toBeInTheDocument();
    expect(screen.getByText("قبل أول فشل بـ 2د")).toBeInTheDocument();
    expect(screen.getByText(/^وقت التغيير /)).toBeInTheDocument();
  });

  it("says plainly when no change was found", () => {
    renderIn("en", <LinkedChange />);
    expect(
      screen.getByText("No deploy or config change in the 4 h before"),
    ).toBeInTheDocument();
  });
});
