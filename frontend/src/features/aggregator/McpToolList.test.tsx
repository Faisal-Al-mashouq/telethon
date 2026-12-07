import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIn } from "@/test/render";
import { McpToolList } from "./McpToolList";

describe("McpToolList", () => {
  it("lists what the agent can call and what CaseRelay sends it", () => {
    renderIn("en", <McpToolList />);
    const calls = screen.getByRole("list", { name: "Your agent can call" });
    expect(within(calls).getAllByRole("listitem")).toHaveLength(5);
    expect(calls).toHaveTextContent("post_fix");
    expect(calls).toHaveTextContent(
      "Posts the fix note and stops the case's timer.",
    );
    const events = screen.getByRole("list", {
      name: "CaseRelay sends your agent",
    });
    expect(within(events).getAllByRole("listitem")).toHaveLength(2);
    expect(events).toHaveTextContent("notify_new_case");
  });

  it("describes the tools in Arabic, keeping the names as code", () => {
    renderIn("ar", <McpToolList />);
    expect(screen.getByText("get_evidence")).toHaveAttribute("dir", "ltr");
    expect(
      screen.getByText("يسحب حزمة الأدلة: التتبع والسجلات والمؤشر."),
    ).toBeInTheDocument();
  });
});
