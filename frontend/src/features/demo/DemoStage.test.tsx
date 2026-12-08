import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nav, resetNav } from "@/test/navigation";
import { renderIn } from "@/test/render";
import {
  DemoStage,
  PRESS_MS,
  RESUME_WITHIN_MS,
  SESSION_KEY,
  readSavedRun,
} from "./DemoStage";
import { stagedRelay } from "./stagedRelay";
import { stagedSentinel } from "./stagedSentinel";

vi.mock("next/navigation", async () =>
  (await import("@/test/navigation")).navigationMock(),
);

const sentinel = {
  view: stagedSentinel({ injectedAt: 0, approvedAt: 0 }, 60_000),
  lane: { mode: "live" as const },
  connected: true,
  prepare: vi.fn(async () => {}),
  ensureInjected: vi.fn(),
  ensureApproved: vi.fn(),
  settle: vi.fn(),
};
const relayDriver = {
  view: stagedRelay({ preparedAt: 0, spawnedAt: 0 }, 60_000),
  lane: { mode: "live" as const },
  approvalQueued: false,
  progress: { spawned: false, approved: false },
  prepare: vi.fn(async () => {}),
  resume: vi.fn(),
  ensureSpawned: vi.fn(),
  approve: vi.fn(),
  settle: vi.fn(),
};
vi.mock("./sentinelDriver", async (original) => ({
  ...(await original<typeof import("./sentinelDriver")>()),
  useSentinelDriver: () => sentinel,
}));
// The stage clock ticks every animation frame while a reveal runs: under fake timers that is
// thousands of renders of the 1920 × 1080 artboard per advance, which timed tests out on a busy
// runner. Here it always ticks at the slow rate; the frames only read `now`, so nothing else changes.
vi.mock("./useStageClock", async (original) => {
  const { useEffect, useState } = await import("react");
  const actual = await original<typeof import("./useStageClock")>();
  return {
    ...actual,
    useStageClock: () => {
      const [now, setNow] = useState(() => Date.now());
      useEffect(() => {
        const id = setInterval(() => setNow(Date.now()), actual.SLOW_TICK_MS);
        return () => clearInterval(id);
      }, []);
      return now;
    },
  };
});
vi.mock("./relayDriver", async (original) => ({
  ...(await original<typeof import("./relayDriver")>()),
  useRelayDriver: () => relayDriver,
}));

const press = (key: string, init: KeyboardEventInit = {}) =>
  act(() => {
    fireEvent.keyDown(window, { key, ...init });
  });
const step = () =>
  document.querySelector("[data-step]")?.getAttribute("data-step");

async function mount(locale: "en" | "ar" = "en") {
  const view = renderIn(locale, <DemoStage />);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(10);
  });
  return view;
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.clearAllMocks();
  resetNav();
  nav.pathname = "/en/demo";
  window.sessionStorage.clear();
});
afterEach(() => vi.useRealTimers());

describe("DemoStage", () => {
  it("prepares a run on first load and opens on the watching frame", async () => {
    await mount();
    expect(sentinel.prepare).toHaveBeenCalledOnce();
    expect(relayDriver.prepare).toHaveBeenCalledOnce();
    expect(step()).toBe("watching");
    expect(
      screen.getByText("Sentinel watches every event before anyone calls."),
    ).toBeInTheDocument();
    expect(JSON.parse(sessionStorage.getItem(SESSION_KEY)!)).toMatchObject({
      step: 0,
      build: 0,
    });
  });

  it("walks the frames with the clicker, settling a reveal before moving on", async () => {
    await mount();
    press("PageDown");
    expect(step()).toBe("detect");
    expect(sentinel.ensureInjected).toHaveBeenCalled();
    // The dot grid is still filling: the first press settles it.
    press("PageDown");
    expect(step()).toBe("detect");
    expect(sentinel.settle).toHaveBeenCalled();
    press("PageDown");
    expect(step()).toBe("guardrail");
    press("ArrowLeft");
    expect(step()).toBe("detect");
  });

  it("presses the guardrail's approve on Next, then shows the fix", async () => {
    await mount();
    press("2", { code: "Digit2", shiftKey: true });
    expect(step()).toBe("guardrail");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(700);
    });
    press("PageDown");
    expect(sentinel.ensureApproved).toHaveBeenCalled();
    expect(document.querySelector("[data-approve]")).toHaveAttribute(
      "data-pressed",
      "true",
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(PRESS_MS + 10);
    });
    expect(step()).toBe("fix");
  });

  it("approves on the L2 frame with A A, or with the first Next", async () => {
    await mount();
    press("6", { code: "Digit6", shiftKey: true });
    expect(step()).toBe("approve");
    expect(relayDriver.ensureSpawned).toHaveBeenCalled();
    press("a", { code: "KeyA" });
    expect(screen.getByText("Press A again")).toBeInTheDocument();
    press("a", { code: "KeyA" });
    expect(relayDriver.approve).toHaveBeenCalledOnce();
    press("PageDown");
    expect(step()).toBe("partner");
  });

  it("does not spawn the other customers with ?spawn=0", async () => {
    nav.search = "spawn=0";
    await mount();
    press("5", { code: "Digit5", shiftKey: true });
    expect(step()).toBe("investigate");
    expect(relayDriver.ensureSpawned).not.toHaveBeenCalled();
  });

  it("opens the money frame on the national operator; keys 1-3 switch, Next does nothing", async () => {
    await mount();
    press("7", { code: "Digit7", shiftKey: true });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6000);
    });
    press("PageDown");
    expect(step()).toBe("scale");
    const chosen = () =>
      screen
        .getAllByRole("button", { pressed: true })
        .map((b) => b.textContent);
    expect(chosen()[0]).toContain("National operator");
    expect(screen.getByText("SAR 15.6M cut a year · 3.8×")).toBeInTheDocument();
    await act(async () => {
      // Past the 600 ms reveal by more than one slow clock tick (250 ms).
      await vi.advanceTimersByTimeAsync(1000);
    });
    press("PageDown");
    expect(chosen()[0]).toContain("National operator");
    press("1", { code: "Digit1" });
    expect(chosen()[0]).toContain("Digital brand");
    await act(async () => {
      // Past the 600 ms reveal by more than one slow clock tick (250 ms).
      await vi.advanceTimersByTimeAsync(1000);
    });
    press("PageDown");
    press("PageDown");
    expect(step()).toBe("scale");
    expect(chosen()[0]).toContain("Digital brand");
    expect(screen.getByRole("button", { name: /Next/ })).toBeDisabled();
  });

  it("finishes L1's checks at once on a Next during them, and moves on with the next", async () => {
    await mount();
    press("5", { code: "Digit5", shiftKey: true });
    const verdict = () => document.querySelector("[data-verdict]");
    expect(verdict()).toHaveAttribute("aria-hidden", "true");
    press("PageDown");
    expect(step()).toBe("investigate");
    expect(verdict()).toHaveAttribute("aria-hidden", "false");
    expect(document.querySelectorAll("[data-calls] li")).toHaveLength(7);
    press("PageDown");
    expect(step()).toBe("approve");
  });

  it("moves on with A A once the case is approved, as Next does", async () => {
    await mount();
    press("6", { code: "Digit6", shiftKey: true });
    press("a", { code: "KeyA" });
    press("a", { code: "KeyA" });
    expect(relayDriver.approve).toHaveBeenCalledOnce();
    expect(step()).toBe("approve");
    press("a", { code: "KeyA" });
    press("a", { code: "KeyA" });
    expect(step()).toBe("partner");
  });

  it("has Nova fix it and both Arabic updates on Hana's phone within 6 s", async () => {
    await mount();
    press("7", { code: "Digit7", shiftKey: true });
    expect(step()).toBe("partner");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4000);
    });
    expect(
      document.querySelectorAll("[data-agent-steps] [data-kind]"),
    ).toHaveLength(3);
    expect(screen.getAllByText("Hand-off to fix: 17 s").length).toBeGreaterThan(
      0,
    );
    // Hana's second update, the fix, has reached her phone.
    expect(
      screen.getByText(/أصدرت نوفا موبايل شريحتك الإلكترونية/),
    ).toBeInTheDocument();
  });

  it("plays itself on P at the target pace, and any key takes back control", async () => {
    await mount();
    press("p", { code: "KeyP" });
    expect(document.querySelector("[data-autoplay=true]")).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5600);
    });
    expect(step()).toBe("detect");
    press("x", { code: "KeyX" });
    expect(document.querySelector("[data-autoplay=true]")).toBeNull();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(step()).toBe("detect");
  });

  it("blanks the artboard on B and brings it back on any key", async () => {
    await mount();
    press("b", { code: "KeyB" });
    expect(document.querySelector("[data-blanked]")).toBeInTheDocument();
    press("x", { code: "KeyX" });
    expect(document.querySelector("[data-blanked]")).toBeNull();
  });

  it("resets the run on R R", async () => {
    await mount();
    press("3", { code: "Digit3", shiftKey: true });
    press("r", { code: "KeyR" });
    press("r", { code: "KeyR" });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(sentinel.prepare).toHaveBeenCalledTimes(2);
    expect(step()).toBe("watching");
  });

  it("resumes a reload past frame 5 with what the run had done, so the 20 aren't added twice", async () => {
    const preparedAt = Date.now() - 5000;
    sessionStorage.setItem(
      SESSION_KEY,
      JSON.stringify({
        preparedAt,
        step: 6,
        build: 0,
        relay: { spawned: true, approved: false },
      }),
    );
    await mount();
    expect(relayDriver.resume).toHaveBeenCalledWith(preparedAt, {
      spawned: true,
      approved: false,
    });
    expect(step()).toBe("approve");
  });

  it("cancels a guardrail press in flight when the presenter jumps", async () => {
    await mount();
    press("2", { code: "Digit2", shiftKey: true });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(700);
    });
    press("PageDown");
    press("5", { code: "Digit5", shiftKey: true });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(PRESS_MS + 10);
    });
    expect(step()).toBe("investigate");
  });

  it("picks up this tab's run after a reload instead of resetting", async () => {
    sessionStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ preparedAt: Date.now() - 5000, step: 4, build: 0 }),
    );
    await mount("ar");
    expect(sentinel.prepare).not.toHaveBeenCalled();
    expect(relayDriver.resume).toHaveBeenCalled();
    expect(step()).toBe("chat");
    expect(sentinel.ensureApproved).toHaveBeenCalled();
  });
});

describe("readSavedRun", () => {
  it("ignores a stale or broken saved run", () => {
    sessionStorage.setItem(SESSION_KEY, "{not json");
    expect(readSavedRun(Date.now())).toBeUndefined();
    sessionStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ preparedAt: 0, step: 3, build: 0 }),
    );
    expect(readSavedRun(RESUME_WITHIN_MS + 1)).toBeUndefined();
    expect(readSavedRun(1000)).toEqual({
      preparedAt: 0,
      step: 3,
      build: 0,
      relay: { spawned: false, approved: false },
    });
  });
});
