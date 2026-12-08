import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeEventSource, asEventSource } from "@/test/fakeEventSource";
import { renderIn } from "@/test/render";
import { esimAwaitingSnapshot, openingSnapshot } from "@/test/sentinelFixture";
import { createSentinelApi } from "./sentinelApi";
import { SentinelPresenterGroup } from "./SentinelPresenterGroup";
import { configureSentinelBackend, useSentinel } from "./useSentinel";

vi.mock("sonner", () => ({
  toast: { message: vi.fn(), success: vi.fn(), error: vi.fn() },
}));

const fetch = vi.fn<typeof globalThis.fetch>();
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status });

function live(snapshot = openingSnapshot) {
  configureSentinelBackend(
    createSentinelApi("http://api.test", { fetch, EventSource: asEventSource }),
  );
  useSentinel.setState({ snapshot, connection: "live" });
}

beforeEach(() => {
  FakeEventSource.reset();
  fetch.mockReset();
  vi.mocked(toast.message).mockClear();
});
afterEach(() => configureSentinelBackend(undefined));

describe("SentinelPresenterGroup", () => {
  it("plants a defect and says how many events went in", async () => {
    live();
    fetch.mockResolvedValue(
      json(202, { defect: "payment", events: 194, at: 1 }),
    );
    renderIn("en", <SentinelPresenterGroup />);
    await userEvent.click(screen.getByRole("button", { name: "1 Payment" }));
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toEqual({
      defect: "payment",
    });
    expect(toast.message).toHaveBeenCalledWith("194 events sent to Sentinel");
  });

  it("disables a defect once planted", () => {
    live(esimAwaitingSnapshot);
    renderIn("en", <SentinelPresenterGroup />);
    expect(screen.getByRole("button", { name: "1 Payment" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "2 eSIM" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "3 Silent" })).toBeEnabled();
  });

  it("asks for a second click before resetting Sentinel", async () => {
    live(esimAwaitingSnapshot);
    fetch.mockResolvedValue(json(200, { ...openingSnapshot, revision: 900 }));
    renderIn("en", <SentinelPresenterGroup />);
    await userEvent.click(
      screen.getByRole("button", { name: "Reset Sentinel" }),
    );
    expect(fetch).not.toHaveBeenCalled();
    await userEvent.click(
      screen.getByRole("button", { name: "Click again to reset Sentinel" }),
    );
    expect(String(fetch.mock.calls[0][0])).toBe(
      "http://api.test/api/sentinel/demo/reset",
    );
    expect(toast.message).toHaveBeenCalledWith("Sentinel reset");
    expect(useSentinel.getState().snapshot?.revision).toBe(900);
  });

  it("disarms the reset after a few seconds", () => {
    vi.useFakeTimers();
    try {
      live();
      renderIn("en", <SentinelPresenterGroup />);
      act(() => screen.getByRole("button", { name: "Reset Sentinel" }).click());
      expect(
        screen.getByRole("button", { name: "Click again to reset Sentinel" }),
      ).toBeInTheDocument();
      act(() => vi.advanceTimersByTime(3_000));
      expect(
        screen.getByRole("button", { name: "Reset Sentinel" }),
      ).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("can't plant anything without a backend", () => {
    configureSentinelBackend(undefined);
    renderIn("ar", <SentinelPresenterGroup />);
    expect(screen.getByRole("button", { name: "1 الدفع" })).toBeDisabled();
  });
});
