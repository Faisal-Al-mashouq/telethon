import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDemo } from "@/store/demo";
import { nav, resetNav } from "@/test/navigation";
import { useScreenState } from "./useScreenState";

vi.mock("next/navigation", async () =>
  (await import("@/test/navigation")).navigationMock(),
);
beforeEach(resetNav);

describe("useScreenState", () => {
  it("is loading until the demo data is ready", () => {
    useDemo.setState({ ready: false });
    expect(renderHook(() => useScreenState()).result.current.state).toBe(
      "loading",
    );
    useDemo.setState({ ready: true });
    expect(renderHook(() => useScreenState()).result.current.state).toBe(
      "ready",
    );
  });

  it("can be forced into any state from the URL for review", () => {
    useDemo.setState({ ready: true });
    for (const forced of ["empty", "loading", "error"] as const) {
      nav.search = `state=${forced}`;
      expect(renderHook(() => useScreenState()).result.current.state).toBe(
        forced,
      );
    }
  });

  it("retries by dropping the forced state", () => {
    useDemo.setState({ ready: true });
    nav.pathname = "/en/console";
    nav.search = "state=error&case=CR-1";
    renderHook(() => useScreenState()).result.current.retry();
    expect(nav.replace).toHaveBeenCalledWith("/en/console?case=CR-1");
  });
});
