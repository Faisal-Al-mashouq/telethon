import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeEventSource, asEventSource } from "@/test/fakeEventSource";
import { renderIn } from "@/test/render";
import {
  esimAwaitingSnapshot,
  esimRunning,
  fullDemoSnapshot,
  nextSnapshot,
  openingSnapshot,
} from "@/test/sentinelFixture";
import { createSentinelApi } from "./sentinelApi";
import { SentinelScreen } from "./SentinelScreen";
import type { SentinelSnapshot } from "./types";
import { configureSentinelBackend } from "./useSentinel";

vi.mock("sonner", () => ({
  toast: { message: vi.fn(), success: vi.fn(), error: vi.fn() },
}));

const fetch = vi.fn<typeof globalThis.fetch>();

function live() {
  configureSentinelBackend(
    createSentinelApi("http://api.test", { fetch, EventSource: asEventSource }),
  );
}

function push(snapshot: SentinelSnapshot) {
  act(() => FakeEventSource.last?.emit("snapshot", JSON.stringify(snapshot)));
}

beforeEach(() => {
  FakeEventSource.reset();
  fetch.mockReset();
});
afterEach(() => {
  configureSentinelBackend(undefined);
  vi.useRealTimers();
});

describe("SentinelScreen", () => {
  it("explains that Sentinel needs the server in local mode", () => {
    configureSentinelBackend(undefined);
    renderIn("en", <SentinelScreen />);
    expect(
      screen.getByText("Sentinel runs on the CaseRelay server"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Start the backend and set NEXT_PUBLIC_CASERELAY_API_URL to watch live detection.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("log")).not.toBeInTheDocument();
  });

  it("still shows the last seven days in local mode, so the page is never empty", () => {
    configureSentinelBackend(undefined);
    renderIn("en", <SentinelScreen />);
    expect(
      screen.getByRole("heading", {
        name: "Caught and fixed earlier · last 7 days",
      }),
    ).toBeInTheDocument();
    const rows = within(
      screen.getByRole("table", {
        name: "Incidents Sentinel caught in the last 7 days, newest first",
      }),
    ).getAllByRole("row");
    expect(rows).toHaveLength(9);
    // The local default cost: SAR 11 per avoided contact.
    expect(screen.getByText("SAR 2,167")).toBeInTheDocument();
  });

  it("says the same in Arabic", () => {
    configureSentinelBackend(undefined);
    renderIn("ar", <SentinelScreen />);
    expect(
      screen.getByText("الحارس يشتغل على خادم CaseRelay"),
    ).toBeInTheDocument();
  });

  it("shows a loading state until the first snapshot", () => {
    live();
    renderIn("en", <SentinelScreen />);
    expect(
      screen.getByRole("status", { name: "Loading…" }),
    ).toBeInTheDocument();
  });

  it("says it can't reach the server after a while without a snapshot", () => {
    vi.useFakeTimers();
    live();
    renderIn("en", <SentinelScreen />);
    act(() => FakeEventSource.last?.fail(0));
    act(() => vi.advanceTimersByTime(5_000));
    expect(screen.getByText("Can't reach Sentinel")).toBeInTheDocument();
  });

  it("opens on a calm all-clear frame while nothing is wrong", () => {
    live();
    renderIn("en", <SentinelScreen />);
    push(openingSnapshot);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Sentinel",
    );
    expect(screen.getByText("All clear today")).toBeInTheDocument();
    expect(screen.getByText("0 pre-cases open")).toBeInTheDocument();
    expect(screen.getByText("Today · live")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: "Caught and fixed earlier · last 7 days",
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("log")).toBeInTheDocument();
    expect(screen.getByTestId("sentinel-side")).toHaveClass("sticky");
    expect(screen.getByText("Live · 21.0 events/s")).toBeInTheDocument();
    expect(
      screen.getByRole("table", { name: "Playbooks" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("list", { name: "Guardrails" }),
    ).toBeInTheDocument();
  });

  it("shows the newest open incident and approves it", async () => {
    fetch.mockResolvedValue(
      new Response(JSON.stringify(esimRunning), { status: 202 }),
    );
    live();
    renderIn("en", <SentinelScreen />);
    push(esimAwaitingSnapshot);
    expect(screen.queryByText("All clear today")).not.toBeInTheDocument();
    // The history moves below the incident instead of disappearing.
    expect(
      screen.getByRole("heading", {
        name: "Caught and fixed earlier · last 7 days",
      }),
    ).toBeInTheDocument();
    const detail = screen.getByRole("article");
    expect(within(detail).getByRole("heading", { level: 2 })).toHaveTextContent(
      "eSIM downloads failing on Galaxy A56 5G",
    );
    const approve = screen.getByRole("button", {
      name: "Approve and fix 312 customers",
    });
    await userEvent.click(approve);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(approve).toHaveAttribute("aria-disabled", "true");
  });

  it("switches the detail when another incident is clicked", async () => {
    live();
    renderIn("en", <SentinelScreen />);
    push(esimAwaitingSnapshot);
    await userEvent.click(screen.getByRole("button", { name: /PSP-2/ }));
    expect(
      within(screen.getByRole("article")).getByRole("heading", { level: 2 }),
    ).toHaveTextContent("Card payments via PSP-2 captured, no order created");
  });

  it("brings a newly published incident into view and announces it", () => {
    live();
    renderIn("en", <SentinelScreen />);
    push(esimAwaitingSnapshot);
    push(fullDemoSnapshot);
    expect(
      within(screen.getByRole("article")).getByRole("heading", { level: 2 }),
    ).toHaveTextContent("Paying for data but no sessions");
    expect(
      screen.getByText(/^New incident: Paying for data/),
    ).toBeInTheDocument();
  });

  it("keeps a fixed incident on screen instead of saying all clear", () => {
    live();
    renderIn("en", <SentinelScreen />);
    push(
      nextSnapshot(esimAwaitingSnapshot, {
        incidents: [esimAwaitingSnapshot.incidents[1]],
      }),
    );
    expect(screen.queryByText("All clear today")).not.toBeInTheDocument();
    expect(screen.getByRole("article")).toHaveTextContent("Fixed");
  });

  it("never adds the sample history to today's live tiles", () => {
    live();
    renderIn("en", <SentinelScreen />);
    push(fullDemoSnapshot);
    const tiles = screen.getByRole("region", {
      name: "Sentinel headline numbers",
    });
    expect(within(tiles).getByText("761")).toBeInTheDocument();
    expect(within(tiles).getByText("SAR 8,261")).toBeInTheDocument();
  });

  it("lays out the history in Arabic too", () => {
    live();
    renderIn("ar", <SentinelScreen />);
    push(openingSnapshot);
    expect(screen.getByText("كل شي سليم اليوم")).toBeInTheDocument();
    expect(screen.getByText("اليوم · مباشر")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: "لقطها وصلّحها قبل اليوم · آخر 7 أيام",
      }),
    ).toBeInTheDocument();
  });

  it("lists the customers who need a person", () => {
    live();
    renderIn("en", <SentinelScreen />);
    push(fullDemoSnapshot);
    expect(
      screen.getByRole("list", { name: "Needs a person" }),
    ).toBeInTheDocument();
  });
});
