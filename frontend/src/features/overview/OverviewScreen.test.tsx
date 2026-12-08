import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDemo } from "@/store/demo";
import { esimAwaitingSnapshot } from "@/test/sentinelFixture";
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
  it("greets the reviewer by first name and says what CaseRelay does", () => {
    renderIn("en", <OverviewScreen />);
    expect(
      screen.getByRole("heading", { level: 1, name: /, Layla$/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /^CaseRelay relays every complaint to whoever owns the fault/,
      ),
    ).toBeInTheDocument();
  });

  it("leads with the relay, then what it achieved, then the reviewer's lists", () => {
    renderIn("en", <OverviewScreen />);
    const headings = screen
      .getAllByRole("heading", { level: 2 })
      .map((h) => h.textContent);
    expect(headings.slice(0, 4)).toEqual([
      "The relay, live",
      "What it achieved",
      "Needs your review",
      "SLA health",
    ]);
    expect(
      screen.getByRole("list", { name: "The relay's five stages" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Open incidents" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Where open cases sit" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /AI agents/ })).toHaveAttribute(
      "href",
      "/en/agents",
    );
    expect(
      screen.getByRole("img", {
        name: "Waiting for your review: 2 on track, 3 under 2 hours left, 1 past SLA",
      }),
    ).toBeInTheDocument();
  });

  it("drops the old tiles, sparklines, funnel and agents strip", () => {
    renderIn("en", <OverviewScreen />);
    expect(
      screen.queryByRole("list", { name: "At a glance" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("img", { name: /^Last 7 days/ }),
    ).not.toBeInTheDocument();
  });

  it("leaves Sentinel out in local mode, where Sentinel can't run", () => {
    renderIn("en", <OverviewScreen />);
    expect(screen.queryByText(/Sentinel live/)).not.toBeInTheDocument();
    expect(screen.queryByText("Found before the call")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /Open Sentinel/ }),
    ).not.toBeInTheDocument();
  });

  it("brings Sentinel in, polled, once the server answers", async () => {
    const api = { state: vi.fn().mockResolvedValue(esimAwaitingSnapshot) };
    renderIn("en", <OverviewScreen sentinelApi={api} />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(
      screen.getByText("Sentinel live · 12,000 lines watched"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("list", { name: "Sentinel's lane" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Found before the call")).toBeInTheDocument();
  });

  it("names where its figures come from", () => {
    renderIn("en", <OverviewScreen />);
    expect(screen.getByText(/^Synthetic demo data\./)).toBeInTheDocument();
  });

  it("sits in the same centred column as Scorecard and Incidents", () => {
    renderIn("en", <OverviewScreen />);
    const h1 = screen.getByRole("heading", { level: 1 });
    expect(h1).toHaveClass("text-xl", "font-semibold");
    expect(h1.closest("[data-page-container]")).not.toBeNull();
  });

  it("lines the rows below the hero up on two equal columns", () => {
    renderIn("en", <OverviewScreen />);
    const page = screen
      .getByRole("heading", { level: 1 })
      .closest("[data-page-container]")!;
    const rows = [...page.querySelectorAll(":scope > .grid")];
    expect(rows).toHaveLength(2);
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
    expect(screen.getByText(/^CaseRelay يوصل كل شكوى/)).toBeInTheDocument();
  });
});
