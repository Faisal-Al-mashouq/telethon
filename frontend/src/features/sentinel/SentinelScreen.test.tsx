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
    expect(screen.getByText("All clear")).toBeInTheDocument();
    expect(
      screen.getByText("12,000 subscribers watched, 0 pre-cases."),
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
    expect(screen.queryByText("All clear")).not.toBeInTheDocument();
    const detail = screen.getByRole("article");
    expect(within(detail).getByRole("heading", { level: 2 })).toHaveTextContent(
      "eSIM downloads failing on Pixel 9a",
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
    await userEvent.click(screen.getByRole("button", { name: /route B/ }));
    expect(
      within(screen.getByRole("article")).getByRole("heading", { level: 2 }),
    ).toHaveTextContent("Payments captured on gateway route B");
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
    expect(screen.queryByText("All clear")).not.toBeInTheDocument();
    expect(screen.getByRole("article")).toHaveTextContent("Fixed");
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
