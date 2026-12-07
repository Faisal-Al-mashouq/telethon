import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { McpActivity } from "@/data/types";
import { renderIn } from "@/test/render";
import { McpActivityLog } from "./McpActivityLog";

const T0 = new Date(2026, 11, 7, 11, 0, 0).getTime();

const activity: McpActivity[] = [
  {
    id: "a2",
    at: T0 + 7_000,
    direction: "in",
    tool: "get_case",
    aggregatorCaseId: "AC-1040",
    summary: { en: "Agent read case AC-1040", ar: "قرأ الوكيل الحالة AC-1040" },
  },
  {
    id: "a1",
    at: T0,
    direction: "out",
    tool: "notify_new_case",
    aggregatorCaseId: "AC-1040",
    summary: {
      en: "New case AC-1040 available to the agent",
      ar: "الحالة AC-1040 متاحة للوكيل",
    },
  },
];

describe("McpActivityLog", () => {
  it("lists each call with its time, direction, tool and summary", () => {
    renderIn("en", <McpActivityLog activity={activity} />);
    const rows = within(
      screen.getByRole("list", { name: "Agent activity, newest first" }),
    ).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent("11:00:07");
    expect(rows[0]).toHaveTextContent("From your agent");
    expect(rows[0]).toHaveTextContent("get_case");
    expect(rows[0]).toHaveTextContent("Agent read case AC-1040");
    expect(rows[1]).toHaveTextContent("To your agent");
    expect(
      within(rows[1]).getByRole("link", { name: "AC-1040" }),
    ).toHaveAttribute("href", "/en/aggregator/cases/AC-1040");
  });

  it("mirrors the direction arrows in Arabic", () => {
    const { container } = renderIn(
      "ar",
      <McpActivityLog activity={activity} />,
    );
    expect(screen.getByText("قرأ الوكيل الحالة AC-1040")).toBeInTheDocument();
    const arrows = container.querySelectorAll("li svg");
    expect(arrows.length).toBeGreaterThan(0);
    for (const svg of arrows)
      expect(svg.getAttribute("class")).toContain("rtl:-scale-x-100");
  });

  it("says when there is no activity yet", () => {
    renderIn("en", <McpActivityLog activity={[]} />);
    expect(screen.getByText("No agent activity yet")).toBeInTheDocument();
  });
});
