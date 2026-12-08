import { act, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SentinelApi } from "@/features/sentinel/sentinelApi";
import type { SentinelSnapshot } from "@/features/sentinel/types";
import { renderIn } from "@/test/render";
import { fullDemoSnapshot, openingSnapshot } from "@/test/sentinelFixture";
import { SentinelTile } from "./SentinelTile";

function fakeApi(...snapshots: SentinelSnapshot[]) {
  const state = vi.fn<SentinelApi["state"]>();
  for (const s of snapshots) state.mockResolvedValueOnce(s);
  state.mockResolvedValue(snapshots[snapshots.length - 1]);
  return { state };
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
  });
}

describe("SentinelTile", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("shows nothing without a backend", () => {
    const { container } = renderIn("en", <SentinelTile api={undefined} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows nothing until the first answer", () => {
    const api = { state: vi.fn(() => new Promise<SentinelSnapshot>(() => {})) };
    const { container } = renderIn("en", <SentinelTile api={api} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("says what Sentinel caught before anyone called, and links to it", async () => {
    const api = fakeApi(fullDemoSnapshot);
    renderIn("en", <SentinelTile api={api} />);
    await flush();
    const link = screen.getByRole("link", {
      name: /Caught before anyone called/,
    });
    expect(link).toHaveAttribute("href", "/en/sentinel");
    const { incidents, counters } = fullDemoSnapshot;
    expect(link).toHaveTextContent(`${incidents.length} incidents`);
    expect(link).toHaveTextContent(
      `${counters.verified.toLocaleString("en-US")} customers fixed`,
    );
    expect(link).toHaveTextContent(`${counters.inboundContacts} contacts`);
  });

  it("reads all clear before anything is planted", async () => {
    renderIn("en", <SentinelTile api={fakeApi(openingSnapshot)} />);
    await flush();
    expect(screen.getByRole("link")).toHaveTextContent(
      /All clear: 12,000 subscribers watched/,
    );
  });

  it("refreshes on its own", async () => {
    const api = fakeApi(openingSnapshot, fullDemoSnapshot);
    renderIn("en", <SentinelTile api={api} intervalMs={5000} />);
    await flush();
    expect(screen.getByRole("link")).toHaveTextContent(/All clear/);
    await act(async () => {
      vi.advanceTimersByTime(5000);
      await Promise.resolve();
    });
    expect(api.state).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("link")).toHaveTextContent(/customers fixed/);
  });

  it("stays quiet when the server can't be reached", async () => {
    const api = { state: vi.fn().mockRejectedValue(new Error("down")) };
    const { container } = renderIn("en", <SentinelTile api={api} />);
    await flush();
    expect(container).toBeEmptyDOMElement();
  });

  it("speaks Arabic", async () => {
    renderIn("ar", <SentinelTile api={fakeApi(fullDemoSnapshot)} />);
    await flush();
    const link = screen.getByRole("link", { name: /لقطه الحارس قبل/ });
    expect(link).toHaveAttribute("href", "/ar/sentinel");
  });
});
