import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { createInitialData } from "@/data/engine";
import { renderIn } from "@/test/render";
import { RelayFunnel } from "./RelayFunnel";
import { relayFunnel } from "./select";

const NOW = Date.UTC(2026, 11, 7, 9, 0);
const stages = () => relayFunnel(createInitialData(NOW), NOW, 19);

describe("RelayFunnel", () => {
  it("sums the last 24 hours down the relay in one sentence", () => {
    renderIn("en", <RelayFunnel stages={stages()} />);
    const region = screen.getByRole("region", {
      name: "The relay, last 24 hours",
    });
    expect(
      within(region).getByRole("img", {
        name: "Last 24 hours: 28 conversations with L0, 9 handed to L1, 9 reached your review, 1 sent to the owner.",
      }),
    ).toBeInTheDocument();
  });

  it("names every level and its count, with L2 as the reviewer", () => {
    renderIn("en", <RelayFunnel stages={stages()} />);
    const rows = document.querySelectorAll("[data-stage]");
    expect([...rows].map((r) => r.textContent)).toEqual([
      "L0Talked to L028",
      "L1Handed to L19",
      "L2Reached your review9",
      "OwnerSent to the owner1",
    ]);
  });

  it("draws each bar against L0's conversations, without animating in", () => {
    renderIn("en", <RelayFunnel stages={stages()} />);
    const bars = [...document.querySelectorAll<HTMLElement>("[data-bar]")];
    // Compare numbers, not strings: browsers (and jsdom 31+) serialize a percentage to
    // six significant digits, so "32.142857142857146%" reads back as "32.1429%".
    for (const bar of bars) expect(bar.style.width).toMatch(/%$/);
    expect(bars.map((b) => parseFloat(b.style.width))).toEqual([
      100,
      expect.closeTo((9 / 28) * 100, 3),
      expect.closeTo((9 / 28) * 100, 3),
      expect.closeTo((1 / 28) * 100, 3),
    ]);
    for (const bar of bars) {
      expect(bar.className).not.toMatch(/animate|transition/);
    }
  });

  it("marks L0 and L1's counts as the agents' work, and what L0 closed alone", () => {
    renderIn("en", <RelayFunnel stages={stages()} />);
    expect(
      screen.getByRole("img", { name: "Written by AI" }),
    ).toBeInTheDocument();
    expect(screen.getByText("L0 resolved 19 on its own")).toBeInTheDocument();
  });

  it("draws an empty bar, not a broken one, when nothing came in", () => {
    renderIn(
      "en",
      <RelayFunnel stages={stages().map((s) => ({ ...s, count: 0 }))} />,
    );
    const bars = [...document.querySelectorAll<HTMLElement>("[data-bar]")];
    expect(bars).toHaveLength(4);
    for (const bar of bars) expect(bar.style.width).toBe("0%");
  });

  it("speaks Arabic", () => {
    renderIn("ar", <RelayFunnel stages={stages()} />);
    expect(
      screen.getByRole("region", { name: "مسار الحالات خلال آخر 24 ساعة" }),
    ).toBeInTheDocument();
    expect(screen.getByText("وصلت إلى مراجعتك")).toBeInTheDocument();
  });
});
