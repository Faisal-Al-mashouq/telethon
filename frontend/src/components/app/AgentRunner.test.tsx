import { render } from "@testing-library/react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { approve } from "@/data/engine";
import { useDemo } from "@/store/demo";
import { AgentRunner } from "./AgentRunner";

const T0 = new Date(2026, 11, 7, 11, 0).getTime();

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
});
afterEach(() => vi.useRealTimers());

describe("AgentRunner", () => {
  it("moves time forward for the agent once the demo is ready", () => {
    useDemo.getState().reset();
    useDemo.setState((s) => ({
      ready: true,
      data: approve(s.data, "CR-24811", "layla", T0),
    }));
    useDemo
      .getState()
      .edit("CR-24829", { owner: "aggregator", aggregatorId: "nova" });
    useDemo.getState().approve("CR-24829");
    const ac = Object.values(useDemo.getState().data.aggregatorCases).find(
      (a) => a.status === "new" && a.aggregatorId === "nova",
    )!;

    render(<AgentRunner />);
    act(() => {
      vi.setSystemTime(T0 + 6000);
      vi.advanceTimersByTime(1000);
    });
    expect(useDemo.getState().data.aggregatorCases[ac.id].status).toBe(
      "acknowledged",
    );
  });

  it("does nothing before the demo has loaded", () => {
    useDemo.setState({ ready: false });
    const tick = vi.spyOn(useDemo.getState(), "tick");
    render(<AgentRunner />);
    act(() => vi.advanceTimersByTime(3000));
    expect(tick).not.toHaveBeenCalled();
  });
});
