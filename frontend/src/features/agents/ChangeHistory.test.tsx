import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ConfigChange } from "@/store/agentConfig";
import { renderIn } from "@/test/render";
import { ChangeHistory } from "./ChangeHistory";

const at = Date.parse("2026-12-07T09:30:00Z");
const change = (c: Partial<ConfigChange>): ConfigChange => ({
  id: `${c.key}-${c.value}`,
  agent: "l1",
  key: "reset",
  by: "layla",
  at,
  ...c,
});

describe("ChangeHistory", () => {
  it("says there are no changes yet", () => {
    renderIn("en", <ChangeHistory changes={[]} />);
    expect(screen.getByText("No changes yet.")).toBeInTheDocument();
  });

  it("describes each change with who made it and when", () => {
    renderIn(
      "en",
      <ChangeHistory
        changes={[
          change({ key: "ownerConfidence", value: 0.65, by: "majed" }),
          change({ key: "owners", value: ["soob", "customer", "unknown"] }),
          change({ key: "timeBudget", value: 90 }),
          change({ key: "tool", tool: "absher.match_id", value: false }),
          change({ key: "reset" }),
        ]}
      />,
    );
    const items = screen.getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Name an owner from: 65%");
    expect(items[0]).toHaveTextContent("Majed Al-Otaibi");
    expect(items[0].querySelector("time")).toHaveAttribute(
      "datetime",
      new Date(at).toISOString(),
    );
    expect(items[1]).toHaveTextContent(
      "Owners L1 may name: Soob, Customer, Unknown",
    );
    expect(items[2]).toHaveTextContent("Time per investigation: 90 s");
    expect(items[3]).toHaveTextContent("Turned off absher.match_id");
    expect(items[4]).toHaveTextContent("Reset to defaults");
  });

  it("speaks Arabic", () => {
    renderIn(
      "ar",
      <ChangeHistory
        changes={[
          change({ agent: "l0", key: "languages", value: ["ar"] }),
          change({ agent: "l0", key: "voice", value: false }),
          change({ agent: "l0", key: "maxTurns", value: 2 }),
        ]}
      />,
    );
    const items = screen.getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("اللغات: العربية");
    expect(items[1]).toHaveTextContent("المكالمات الصوتية: متوقف");
    expect(items[2]).toHaveTextContent("ردّان");
    expect(items[0]).toHaveTextContent("ليلى القحطاني");
  });
});
