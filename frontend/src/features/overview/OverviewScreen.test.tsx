import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDemo } from "@/store/demo";
import type { SentinelSnapshot } from "@/features/sentinel/types";
import { esimAwaitingSnapshot, openingSnapshot } from "@/test/sentinelFixture";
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
  it("leads with what CaseRelay does, and greets the reviewer beside it", () => {
    renderIn("en", <OverviewScreen sentinelApi={null} />);
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "CaseRelay relays every complaint to whoever owns the fault, and back to the customer.",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/^AI investigates; a person approves every diagnosis\./),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/^Good (morning|afternoon|evening), Layla$/),
    ).not.toBe(screen.getByRole("heading", { level: 1 }));
  });

  it("leads with the relay, then what it achieved, then the reviewer's lists", () => {
    renderIn("en", <OverviewScreen sentinelApi={null} />);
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
    // Short enough to read whole at 1280, and free to wrap rather than cut off.
    const agentsNote = screen.getByText(
      "What L0 and L1 know and how they're set up.",
    );
    expect(agentsNote).not.toHaveClass("truncate");
    expect(
      screen.getByRole("img", {
        name: "Waiting for your review: 2 on track, 3 under 2 hours left, 1 past SLA",
      }),
    ).toBeInTheDocument();
  });

  it("drops the old tiles row, but carries their trend lines into the five stages", () => {
    renderIn("en", <OverviewScreen sentinelApi={null} />);
    expect(
      screen.queryByRole("list", { name: "At a glance" }),
    ).not.toBeInTheDocument();
    // Each stage's line: six seeded days, then today's live figure.
    expect(
      screen.getAllByRole("img", { name: /^Sample trend, last 7 days/ }),
    ).toHaveLength(5);
    expect(
      screen.getByRole("img", { name: /^Sample trend.*Today, live: 6\.$/ }),
    ).toBeInTheDocument();
  });

  it("leaves Sentinel out in local mode, where Sentinel can't run", () => {
    renderIn("en", <OverviewScreen sentinelApi={null} />);
    expect(screen.queryByText(/Sentinel/)).not.toBeInTheDocument();
    expect(screen.queryByText("Found before the call")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /Open Sentinel/ }),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/^Synthetic demo data\./)).toHaveTextContent(
      "Live figures come from this demo's state;",
    );
  });

  it("holds Sentinel's place while the first answer is on its way", () => {
    const api = {
      state: vi.fn(() => new Promise<SentinelSnapshot>(() => {})),
    };
    renderIn("en", <OverviewScreen sentinelApi={api} />);
    expect(
      screen.getByText("Connecting to Sentinel…", { selector: "p" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Connecting…")).toBeInTheDocument();
    expect(screen.getByText("Found before the call")).toBeInTheDocument();
  });

  it("brings Sentinel in, polled, once the server answers", async () => {
    const api = { state: vi.fn().mockResolvedValue(esimAwaitingSnapshot) };
    renderIn("en", <OverviewScreen sentinelApi={api} />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByText("Sentinel live")).toBeInTheDocument();
    expect(screen.queryByText(/lines watched/)).not.toBeInTheDocument();
    expect(
      screen.getByRole("list", { name: "Sentinel's lane" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Found before the call")).toBeInTheDocument();
    expect(screen.getByText(/^Synthetic demo data\./)).toHaveTextContent(
      "and from Sentinel",
    );
  });

  it("names the idle line count once, not in the header too", async () => {
    const api = { state: vi.fn().mockResolvedValue(openingSnapshot) };
    renderIn("en", <OverviewScreen sentinelApi={api} />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getAllByText(/12,000 pilot lines watched/)).toHaveLength(1);
  });

  it("sets every card on an opaque surface, as on Sentinel and Scorecard", () => {
    renderIn("en", <OverviewScreen sentinelApi={null} />);
    for (const name of [
      "Needs your review",
      "SLA health",
      "Open incidents",
      "Where open cases sit",
    ])
      expect(screen.getByRole("region", { name })).toHaveClass(
        "bg-surface",
        "shadow-e1",
      );
    expect(screen.getByRole("link", { name: /AI agents/ })).toHaveClass(
      "bg-surface",
    );
  });

  it("sits in the same centred column as Scorecard and Incidents", () => {
    renderIn("en", <OverviewScreen sentinelApi={null} />);
    const h1 = screen.getByRole("heading", { level: 1 });
    expect(h1).toHaveClass("text-xl", "font-semibold");
    expect(h1.closest("[data-page-container]")).not.toBeNull();
  });

  it("lines the rows below the hero up on two equal columns", () => {
    renderIn("en", <OverviewScreen sentinelApi={null} />);
    const page = screen
      .getByRole("heading", { level: 1 })
      .closest("[data-page-container]")!;
    const rows = [...page.querySelectorAll(":scope > .grid")];
    expect(rows).toHaveLength(2);
    for (const row of rows) expect(row).toHaveClass("grid-cols-2", "gap-4");
  });

  it("shows a skeleton until the demo data is loaded", () => {
    useDemo.setState({ ready: false });
    renderIn("en", <OverviewScreen sentinelApi={null} />);
    expect(
      screen.getByRole("status", { name: "Loading…" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
  });

  it("shows an error with a retry", async () => {
    nav.search = "state=error";
    renderIn("en", <OverviewScreen sentinelApi={null} />);
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(nav.replace).toHaveBeenCalledWith("/en/overview");
  });

  it("shows the empty state when forced, or when there are no cases", () => {
    nav.search = "state=empty";
    const { unmount } = renderIn("en", <OverviewScreen sentinelApi={null} />);
    expect(screen.getByText("No cases yet")).toBeInTheDocument();
    unmount();

    nav.search = "";
    useDemo.setState((s) => ({
      data: { ...s.data, cases: {}, incidents: {}, aggregatorCases: {} },
    }));
    renderIn("en", <OverviewScreen sentinelApi={null} />);
    expect(screen.getByText("No cases yet")).toBeInTheDocument();
  });

  it("keeps the thesis and Sentinel's lane above the empty state", async () => {
    useDemo.setState((s) => ({
      data: { ...s.data, cases: {}, incidents: {}, aggregatorCases: {} },
    }));
    const api = { state: vi.fn().mockResolvedValue(esimAwaitingSnapshot) };
    renderIn("en", <OverviewScreen sentinelApi={api} />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByText("No cases yet")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      /^CaseRelay relays every complaint/,
    );
    expect(
      screen.getByRole("list", { name: "Sentinel's lane" }),
    ).toBeInTheDocument();
  });

  it("greets in Arabic", () => {
    nav.pathname = "/ar/overview";
    renderIn("ar", <OverviewScreen sentinelApi={null} />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      /^يوصل CaseRelay كل شكوى/,
    );
    expect(screen.getByText(/ليلى$/)).toBeInTheDocument();
  });
});
