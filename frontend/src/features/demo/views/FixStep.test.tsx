import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { stagedSentinel } from "../stagedSentinel";
import { FixStep } from "./FixStep";

const marks = { injectedAt: 0, approvedAt: 10_000 };
const done = stagedSentinel(marks, 20_000);
const running = stagedSentinel(marks, 12_000);
const NOW = Date.UTC(2026, 11, 8, 9, 5);

describe("FixStep", () => {
  it("ends on 309 verified, 3 to a person, and the tiles 312 · 0 · 0 · 309 · SAR 2,036", () => {
    const { container } = renderIn(
      "en",
      <FixStep sentinel={done} reveal={Infinity} motion now={NOW} />,
    );
    const tiles = container.querySelector("[data-tiles]") as HTMLElement;
    expect(tiles).toHaveTextContent("Detected in≤ 1 s");
    expect(tiles).toHaveTextContent("Customers affected312");
    expect(tiles).toHaveTextContent("Customer contacts0");
    expect(tiles).toHaveTextContent("Tickets0");
    expect(tiles).toHaveTextContent("Fixed before calling309");
    expect(tiles).toHaveTextContent("SAR 2,036");
    expect(tiles).toHaveTextContent("If each had called · SAR 6.59 a contact");
    expect(
      screen.getByRole("img", {
        name: "309 fixed before anyone called",
      }),
    ).toBeInTheDocument();
    expect(container.querySelectorAll("[data-human-queue] li")).toHaveLength(3);
  });

  it("shows the real SMS on the phone and who got it in which language", () => {
    renderIn(
      "en",
      <FixStep sentinel={done} reveal={Infinity} motion now={NOW} />,
    );
    expect(screen.getByText("NovaMobile")).toBeInTheDocument();
    expect(screen.getByText(/Dear customer, the eSIM/)).toBeInTheDocument();
    expect(
      screen.getByText("Sent to 309 · AR 217 · EN 92"),
    ).toBeInTheDocument();
    expect(screen.getAllByText("12:05").length).toBeGreaterThan(0);
  });

  it("counts up while the fix runs", () => {
    renderIn(
      "en",
      <FixStep sentinel={running} reveal={2000} motion now={NOW} />,
    );
    const verified = running.incident!.remediation.verified;
    expect(verified).toBeGreaterThan(0);
    expect(verified).toBeLessThan(309);
    expect(screen.getAllByText(String(verified)).length).toBeGreaterThan(0);
  });

  it("reads in Arabic, the SMS in Arabic", () => {
    renderIn(
      "ar",
      <FixStep sentinel={done} reveal={Infinity} motion now={NOW} />,
    );
    expect(screen.getByText("تم التحقق من إصلاحها")).toBeInTheDocument();
    expect(screen.getByText(/عميلنا العزيز/)).toHaveAttribute("lang", "ar");
  });
});
