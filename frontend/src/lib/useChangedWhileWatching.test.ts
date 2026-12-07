import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useChangedWhileWatching } from "./useChangedWhileWatching";

describe("useChangedWhileWatching", () => {
  it("is false on first render, so nothing animates on arrival", () => {
    const { result } = renderHook(() =>
      useChangedWhileWatching("investigating", "CR-1"),
    );
    expect(result.current).toBe(false);
  });

  it("turns true once the value changes for the same thing", () => {
    const { result, rerender } = renderHook(
      ({ value, scope }) => useChangedWhileWatching(value, scope),
      { initialProps: { value: "investigating", scope: "CR-1" } },
    );
    rerender({ value: "in_review", scope: "CR-1" });
    expect(result.current).toBe(true);
  });

  it("starts over when the viewer moves to something else", () => {
    const { result, rerender } = renderHook(
      ({ value, scope }) => useChangedWhileWatching(value, scope),
      { initialProps: { value: "investigating", scope: "CR-1" } },
    );
    rerender({ value: "in_review", scope: "CR-2" });
    expect(result.current).toBe(false);
    rerender({ value: "with_owner", scope: "CR-2" });
    expect(result.current).toBe(true);
  });

  it("stays true after the value changes back", () => {
    const { result, rerender } = renderHook(
      ({ value }) => useChangedWhileWatching(value, "CR-1"),
      { initialProps: { value: false } },
    );
    rerender({ value: true });
    rerender({ value: false });
    expect(result.current).toBe(true);
  });
});
