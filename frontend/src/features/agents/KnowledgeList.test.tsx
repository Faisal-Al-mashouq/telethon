import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { agents } from "@/data/agents";
import { renderIn } from "@/test/render";
import { KnowledgeList } from "./KnowledgeList";

const now = Date.parse("2026-12-07T09:30:00Z");

describe("KnowledgeList", () => {
  it("lists each source with its type, size, sync time and status", () => {
    renderIn("en", <KnowledgeList agent={agents.l1} now={now} />);
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows).toHaveLength(agents.l1.knowledge.length);
    const codes = rows.find((r) =>
      r.textContent?.includes("Aggregator error codes"),
    )!;
    expect(codes).toHaveTextContent("Error codes");
    expect(codes).toHaveTextContent("211 items");
    expect(codes).toHaveTextContent("Out of date");
    // Synced 26 hours before now.
    expect(codes).toHaveTextContent("yesterday");
  });

  it("says L1 learns from reviewers, but not for L0", () => {
    const { unmount } = renderIn(
      "en",
      <KnowledgeList agent={agents.l1} now={now} />,
    );
    expect(screen.getByText(/learns from every edit/)).toBeInTheDocument();
    unmount();
    renderIn("en", <KnowledgeList agent={agents.l0} now={now} />);
    expect(
      screen.queryByText(/learns from every edit/),
    ).not.toBeInTheDocument();
  });

  it("speaks Arabic", () => {
    renderIn("ar", <KnowledgeList agent={agents.l0} now={now} />);
    expect(
      screen.getByRole("columnheader", { name: "المصدر" }),
    ).toBeInTheDocument();
    expect(screen.getByText("الأسئلة الشائعة للعملاء")).toBeInTheDocument();
  });
});
