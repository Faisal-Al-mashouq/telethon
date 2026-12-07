import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { approve, tick, triggerScenario } from "@/data/engine";
import { useDemo } from "@/store/demo";
import { nav, resetNav } from "@/test/navigation";
import { renderIn } from "@/test/render";
import { AggregatorCasesScreen } from "./AggregatorCasesScreen";

vi.mock("next/navigation", async () =>
  (await import("@/test/navigation")).navigationMock(),
);

beforeEach(() => {
  resetNav();
  nav.pathname = "/en/nova";
  useDemo.getState().reset();
  useDemo.setState({ ready: true });
});

/** Puts a live Scenario 5 case in Nova's portal and returns its id. */
function sendNovaCase() {
  const start = useDemo.getState().data;
  const t0 = start.demoStartedAt;
  let d = triggerScenario(start, 5, t0);
  const caseId = Object.values(d.cases).find(
    (c) => c.openedAt === t0 && c.scenarioId === 5,
  )!.id;
  d = tick(d, t0 + 30_000);
  d = approve(d, caseId, "layla", t0 + 30_000);
  useDemo.setState({ data: d });
  return d.cases[caseId].aggregatorCaseId!;
}

describe("AggregatorCasesScreen", () => {
  it("links the agent chip to the MCP page under Nova's address", () => {
    renderIn("en", <AggregatorCasesScreen />);
    expect(screen.getByRole("link", { name: /Nova Assist/ })).toHaveAttribute(
      "href",
      "/en/nova/mcp",
    );
  });

  it("says when nothing is open and still lists recent fixes", () => {
    renderIn("en", <AggregatorCasesScreen />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Cases from Soob" }),
    ).toBeInTheDocument();
    expect(screen.getByText("No open cases from Soob")).toBeInTheDocument();
    expect(
      screen.getByRole("table", { name: "Recently fixed cases" }),
    ).toHaveTextContent("AC-1031");
  });

  it("lists only this partner's open cases", () => {
    const acId = sendNovaCase();
    renderIn("en", <AggregatorCasesScreen />);
    const open = screen.getByRole("table", { name: "Open cases" });
    expect(open).toHaveTextContent(acId);
    expect(screen.queryByText("AC-1036")).not.toBeInTheDocument();
    expect(screen.getByText("1 customer waiting")).toBeInTheDocument();
  });

  it("shows a loading skeleton until the demo is loaded", () => {
    useDemo.setState({ ready: false });
    renderIn("en", <AggregatorCasesScreen />);
    expect(
      screen.getByRole("status", { name: "Loading…" }),
    ).toBeInTheDocument();
  });

  it("shows the error state with a retry", () => {
    nav.search = "state=error";
    renderIn("en", <AggregatorCasesScreen />);
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load this");
    expect(
      screen.getByRole("button", { name: "Try again" }),
    ).toBeInTheDocument();
  });

  it("shows the empty state in Arabic", () => {
    nav.search = "state=empty";
    renderIn("ar", <AggregatorCasesScreen />);
    expect(screen.getByText("لا حالات مفتوحة من صوب")).toBeInTheDocument();
  });
});
