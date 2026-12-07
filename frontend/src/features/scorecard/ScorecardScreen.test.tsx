import { act, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDemo } from "@/store/demo";
import { nav, resetNav } from "@/test/navigation";
import { renderIn } from "@/test/render";
import { ScorecardScreen } from "./ScorecardScreen";

vi.mock("next/navigation", async () =>
  (await import("@/test/navigation")).navigationMock(),
);

beforeEach(() => {
  resetNav();
  nav.pathname = "/en/scorecard";
  useDemo.getState().reset();
  useDemo.setState({ ready: true });
});

const novaRow = () =>
  screen.getAllByRole("row").find((r) => r.textContent?.includes("Nova"))!;

describe("ScorecardScreen", () => {
  it("sits in the shared page column", () => {
    renderIn("en", <ScorecardScreen />);
    expect(
      screen
        .getByRole("heading", { level: 1 })
        .closest("[data-page-container]"),
    ).not.toBeNull();
  });

  it("shows the aggregator table and the AI numbers from the demo", () => {
    renderIn("en", <ScorecardScreen />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Scorecard" }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("rowheader")).toHaveLength(3);
    expect(
      screen.getByRole("region", { name: /L0 containment/ }),
    ).toHaveTextContent("%");
    expect(
      screen.getByRole("region", { name: /L1 accuracy/ }),
    ).toHaveTextContent("%");
  });

  it("says the 30-day history is sample data", () => {
    renderIn("en", <ScorecardScreen />);
    expect(screen.getByRole("note")).toHaveTextContent(
      "Sample data. The 30-day history is seeded for this demo; only today's cases are live.",
    );
  });

  it("updates live when an aggregator closes a case", () => {
    renderIn("en", <ScorecardScreen />);
    const closedBefore = within(novaRow())
      .getAllByRole("cell")
      .at(-1)!.textContent;
    act(() => {
      const { data } = useDemo.getState();
      const at = data.demoStartedAt;
      useDemo.setState({
        data: {
          ...data,
          aggregatorCases: {
            ...data.aggregatorCases,
            "AGG-TEST": {
              id: "AGG-TEST",
              aggregatorId: "nova",
              scenarioId: 5,
              sourceCaseId: "CR-TEST",
              customerCount: 1,
              status: "fixed",
              sentAt: at,
              slaDueAt: at + 4 * 3_600_000,
              stoppedAt: at + 30 * 60_000,
              remindersSent: 0,
              thread: [],
            },
          },
        },
      });
    });
    const closedAfter = within(novaRow())
      .getAllByRole("cell")
      .at(-1)!.textContent;
    expect(Number(closedAfter)).toBe(Number(closedBefore) + 1);
  });

  it("shows a loading skeleton until the demo is loaded", () => {
    useDemo.setState({ ready: false });
    renderIn("en", <ScorecardScreen />);
    expect(
      screen.getByRole("status", { name: "Loading…" }),
    ).toBeInTheDocument();
  });

  it("shows the error state with a retry", () => {
    nav.search = "state=error";
    renderIn("en", <ScorecardScreen />);
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load this");
  });

  it("shows the empty state before there are scores", () => {
    nav.search = "state=empty";
    renderIn("en", <ScorecardScreen />);
    expect(screen.getByText("No scores yet")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });
});
