import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDemo } from "@/store/demo";
import { nav, resetNav } from "@/test/navigation";
import { renderIn } from "@/test/render";
import { OverviewScreen } from "./OverviewScreen";

vi.mock("next/navigation", async () =>
  (await import("@/test/navigation")).navigationMock(),
);

beforeEach(() => {
  resetNav();
  nav.pathname = "/en/overview";
  useDemo.getState().reset();
  useDemo.setState({ ready: true });
});

describe("OverviewScreen", () => {
  it("greets the reviewer by first name and sums up the queue", () => {
    renderIn("en", <OverviewScreen />);
    expect(
      screen.getByRole("heading", { level: 1, name: /, Layla$/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "6 cases are waiting for your review. One is past its SLA.",
      ),
    ).toBeInTheDocument();
  });

  it("leaves Sentinel's tile out in local mode, where Sentinel can't run", () => {
    renderIn("en", <OverviewScreen />);
    expect(
      screen.queryByRole("link", { name: /Caught before anyone called/ }),
    ).not.toBeInTheDocument();
  });

  it("brings the tiles, lists, owner split and agents together", () => {
    renderIn("en", <OverviewScreen />);
    expect(
      screen.getByRole("list", { name: "At a glance" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Needs your review" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Open incidents" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Where open cases sit" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "AI agents" }),
    ).toBeInTheDocument();
  });

  it("adds the relay, SLA health and seven-day trends, from the live demo", () => {
    renderIn("en", <OverviewScreen />);
    expect(
      screen.getByRole("img", {
        name: /^Last 24 hours: 28 conversations with L0, 9 handed to L1/,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("img", {
        name: "Waiting for your review: 2 on track, 3 under 2 hours left, 1 past SLA",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole("img", { name: /^Last 7 days.*Today: 6\.$/ }),
    ).toHaveLength(1);
  });

  it("sits in the same centred column as Scorecard and Incidents", () => {
    renderIn("en", <OverviewScreen />);
    const h1 = screen.getByRole("heading", { level: 1 });
    expect(h1).toHaveClass("text-xl", "font-semibold");
    expect(h1.closest("[data-page-container]")).not.toBeNull();
  });

  it("lines every row up on the tiles' four columns", () => {
    renderIn("en", <OverviewScreen />);
    const tiles = screen.getByRole("list", { name: "At a glance" });
    const page = tiles.closest("[data-page-container]")!;
    const agents = screen
      .getByRole("region", { name: "AI agents" })
      .querySelector(":scope > .grid")!;
    const rows = [
      ...[...page.querySelectorAll(":scope > .grid")].filter(
        (el) => el !== tiles,
      ),
      agents,
    ] as HTMLElement[];
    expect(tiles).toHaveClass("grid-cols-4", "gap-4");
    // Halves of a 4-column grid with the same gap land on the tiles' middle edge.
    expect(rows).toHaveLength(3);
    for (const row of rows) expect(row).toHaveClass("grid-cols-2", "gap-4");
  });

  it("shows a skeleton until the demo data is loaded", () => {
    useDemo.setState({ ready: false });
    renderIn("en", <OverviewScreen />);
    expect(
      screen.getByRole("status", { name: "Loading…" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
  });

  it("shows an error with a retry", async () => {
    nav.search = "state=error";
    renderIn("en", <OverviewScreen />);
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(nav.replace).toHaveBeenCalledWith("/en/overview");
  });

  it("shows the empty state when forced, or when there are no cases", () => {
    nav.search = "state=empty";
    const { unmount } = renderIn("en", <OverviewScreen />);
    expect(screen.getByText("No cases yet")).toBeInTheDocument();
    unmount();

    nav.search = "";
    useDemo.setState((s) => ({
      data: { ...s.data, cases: {}, incidents: {}, aggregatorCases: {} },
    }));
    renderIn("en", <OverviewScreen />);
    expect(screen.getByText("No cases yet")).toBeInTheDocument();
  });

  it("greets in Arabic", () => {
    nav.pathname = "/ar/overview";
    renderIn("ar", <OverviewScreen />);
    expect(
      screen.getByRole("heading", { level: 1, name: /ليلى$/ }),
    ).toBeInTheDocument();
    expect(screen.getByText(/بانتظار مراجعتك\./)).toBeInTheDocument();
  });
});
