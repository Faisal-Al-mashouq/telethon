import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hydrateDemo, useDemo } from "@/store/demo";
import { adaptRelay, useRelayDriver } from "./relayDriver";

const T0 = new Date(2026, 11, 8, 10, 0).getTime();

beforeEach(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  await hydrateDemo();
});
afterEach(() => vi.useRealTimers());

/** Move the clock on and let the local engine catch up, as AgentRunner does each second. */
function advance(ms: number) {
  for (let left = ms; left > 0; left -= 1000) {
    act(() => {
      vi.advanceTimersByTime(Math.min(1000, left));
      useDemo.getState().tick();
    });
  }
}

function driver() {
  return renderHook(({ now }) => useRelayDriver({ now }), {
    initialProps: { now: Date.now() },
  });
}

describe("useRelayDriver (local engine)", () => {
  it("resets the relay and opens Hana's Arabic eSIM case with L1 on it", async () => {
    const { result } = driver();
    await act(() => result.current.prepare());
    const d = useDemo.getState().data;
    const id = d.chat.caseId!;
    expect(id).toMatch(/^CR-/);
    expect(d.cases[id]).toMatchObject({
      scenarioId: 5,
      orderId: "ORD-77812",
      statement: { locale: "ar" },
    });
    expect(result.current.lane.mode).toBe("live");
    expect(result.current.view).toMatchObject({
      caseId: id,
      customers: 1,
      reviewable: false,
      approval: { state: "waiting" },
    });
    expect(result.current.view.calls).toHaveLength(7);
  });

  it("plays the whole relay: 21 customers, one approval, Nova's fix, everyone told", async () => {
    const { result, rerender } = driver();
    await act(() => result.current.prepare());
    advance(13_000);
    rerender({ now: Date.now() });
    expect(result.current.view.reviewable).toBe(true);
    expect(result.current.view.verdict).toMatchObject({
      confidence: 0.92,
      ownerAggregatorId: "nova",
    });

    act(() => result.current.ensureSpawned());
    act(() => result.current.ensureSpawned());
    advance(2000);
    rerender({ now: Date.now() });
    expect(result.current.view.customers).toBe(21);

    act(() => result.current.approve());
    rerender({ now: Date.now() });
    expect(result.current.view.approval).toMatchObject({
      state: "approved",
      by: "layla",
    });
    expect(result.current.view.partner.status).toBe("new");
    expect(result.current.view.updates.map((u) => u.kind)).toEqual(["ack"]);
    expect(result.current.view.updates[0].locale).toBe("ar");

    advance(18_000);
    rerender({ now: Date.now() });
    const v = result.current.view;
    expect(v.partner.status).toBe("fixed");
    expect(v.partner.steps.map((s) => s.kind)).toEqual([
      "acknowledged",
      "status",
      "fix",
    ]);
    expect(v.partner.fixedInMs).toBeGreaterThanOrEqual(15_000);
    expect(v.partner.fixedInMs).toBeLessThanOrEqual(20_000);
    expect(v.updates.map((u) => u.kind)).toEqual(["ack", "fixed"]);
    expect(v.told).toBe(21);
    expect(result.current.lane.mode).toBe("live");
  });

  it("queues an approval asked for before L1 finishes and sends it when it does", async () => {
    const { result, rerender } = driver();
    await act(() => result.current.prepare());
    act(() => result.current.approve());
    rerender({ now: Date.now() });
    expect(result.current.approvalQueued).toBe(true);
    expect(result.current.view.approval.state).toBe("waiting");
    advance(13_000);
    rerender({ now: Date.now() });
    expect(result.current.approvalQueued).toBe(false);
    expect(result.current.view.approval.state).toBe("approved");
  });

  it("never spawns the 20 again after a reload past frame 5 (21 stays 21)", async () => {
    const first = driver();
    await act(() => first.result.current.prepare());
    advance(13_000);
    act(() => first.result.current.ensureSpawned());
    advance(2000);
    first.rerender({ now: Date.now() });
    expect(first.result.current.view.customers).toBe(21);
    expect(first.result.current.progress).toEqual({
      spawned: true,
      approved: false,
    });
    first.unmount();

    // The reload: a fresh driver resumes the saved run with what it had done.
    const spawn = vi.spyOn(useDemo.getState(), "spawn");
    useDemo.setState({ spawn });
    const again = driver();
    act(() => again.result.current.resume(T0, { spawned: true }));
    act(() => again.result.current.ensureSpawned());
    advance(2000);
    again.rerender({ now: Date.now() });
    expect(spawn).not.toHaveBeenCalled();
    expect(again.result.current.view.customers).toBe(21);
  });

  it("falls back to staged when the store refuses a step, with the same story", async () => {
    const { result, rerender } = driver();
    await act(() => result.current.prepare());
    const refuse = vi
      .spyOn(useDemo.getState(), "spawn")
      .mockReturnValue(Promise.resolve(false));
    useDemo.setState({ spawn: refuse });
    act(() => result.current.ensureSpawned());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    rerender({ now: Date.now() });
    expect(result.current.lane.mode).toBe("staged");
    expect(result.current.view.caseId).toBeUndefined();
    advance(15_000);
    rerender({ now: Date.now() });
    expect(result.current.view.customers).toBe(21);
    act(() => result.current.approve());
    act(() => result.current.settle());
    rerender({ now: Date.now() });
    expect(result.current.view.partner.status).toBe("fixed");
    expect(result.current.view.told).toBe(21);
  });
});

describe("adaptRelay", () => {
  it("is undefined until Hana's case exists", () => {
    expect(
      adaptRelay(useDemo.getState().data, undefined, undefined, Date.now()),
    ).toBeUndefined();
    expect(
      adaptRelay(useDemo.getState().data, "CR-nope", undefined, Date.now()),
    ).toBeUndefined();
  });

  it("shows the backend's own L1 calls when it has them", async () => {
    const { result } = driver();
    await act(() => result.current.prepare());
    const id = useDemo.getState().data.chat.caseId!;
    const v = adaptRelay(
      useDemo.getState().data,
      id,
      {
        caseId: id,
        scenarioId: 5,
        mode: "rigged",
        status: "done",
        calls: [
          {
            id: "x1",
            tool: "orders.read",
            args: { order: "ORD-77812" },
            ref: "ORD-77812",
            finding: "found it",
            signal: true,
            atMs: 750,
          },
        ],
      },
      Date.now(),
    );
    expect(v?.calls).toEqual([
      {
        id: "x1",
        tool: "orders.read",
        args: "order=ORD-77812",
        finding: "found it",
        signal: true,
      },
    ]);
  });
});
