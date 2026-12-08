import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { McpActivity } from "@/data/types";
import { renderIn } from "@/test/render";
import { McpActivityLog } from "./McpActivityLog";

const T0 = Date.UTC(2026, 11, 7, 8, 0, 0); // 11:00:00 in Riyadh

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

/** `n` calls, newest first, one second apart. */
function many(n: number): McpActivity[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `x${i}`,
    at: T0 + (n - i) * 1_000,
    direction: i % 2 ? "in" : "out",
    tool: "get_case",
    summary: { en: `Call ${n - i}`, ar: `استدعاء ${n - i}` },
  }));
}

const logRows = () =>
  within(
    screen.getByRole("list", { name: "Agent activity, newest first" }),
  ).getAllByRole("listitem");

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
    ).toHaveAttribute("href", "/en/nova/cases/AC-1040");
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

  it("shows the newest 50 calls and reveals 50 more at a time", async () => {
    renderIn("en", <McpActivityLog activity={many(120)} />);
    expect(logRows()).toHaveLength(50);
    expect(logRows()[0]).toHaveTextContent("Call 120");
    expect(logRows()[49]).toHaveTextContent("Call 71");

    await userEvent.click(screen.getByRole("button", { name: "Show 50 more" }));
    expect(logRows()).toHaveLength(100);
    expect(logRows()[99]).toHaveTextContent("Call 21");

    await userEvent.click(screen.getByRole("button", { name: "Show 20 more" }));
    expect(logRows()).toHaveLength(120);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("has no button when everything fits", () => {
    renderIn("en", <McpActivityLog activity={many(50)} />);
    expect(logRows()).toHaveLength(50);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("offers more in Arabic", () => {
    renderIn("ar", <McpActivityLog activity={many(53)} />);
    expect(
      screen.getByRole("button", { name: "عرض 3 أنشطة أخرى" }),
    ).toBeInTheDocument();
  });

  it("keeps the Live dot still", () => {
    const { container } = renderIn(
      "en",
      <McpActivityLog activity={activity} />,
    );
    expect(screen.getByText("Live")).toBeInTheDocument();
    expect(container.querySelector(".animate-ping")).toBeNull();
  });

  it("shows a cut-off summary in full on hover", () => {
    renderIn("en", <McpActivityLog activity={activity} />);
    expect(screen.getByText("Agent read case AC-1040")).toHaveAttribute(
      "title",
      "Agent read case AC-1040",
    );
  });
});
