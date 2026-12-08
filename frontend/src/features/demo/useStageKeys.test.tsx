import { act, fireEvent, render, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useStageKeys, type StageKeyHandlers } from "./useStageKeys";

function handlers(patch: Partial<StageKeyHandlers> = {}): StageKeyHandlers {
  return {
    blank: false,
    approveEnabled: false,
    sizesEnabled: false,
    onNext: vi.fn(),
    onBack: vi.fn(),
    onJump: vi.fn(),
    onSize: vi.fn(),
    onBlank: vi.fn(),
    onFullscreen: vi.fn(),
    onReset: vi.fn(),
    onApprove: vi.fn(),
    onAutoPlay: vi.fn(),
    onTakeBack: vi.fn(),
    ...patch,
  };
}

const press = (key: string, init: KeyboardEventInit = {}) =>
  fireEvent.keyDown(window, { key, ...init });

beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
afterEach(() => vi.useRealTimers());

describe("useStageKeys", () => {
  it("advances on the clicker's keys, in either reading direction", () => {
    const h = handlers();
    renderHook(() => useStageKeys(h));
    for (const key of ["ArrowRight", "PageDown", " ", "Enter"]) press(key);
    expect(h.onNext).toHaveBeenCalledTimes(4);
    press("ArrowLeft");
    press("PageUp");
    expect(h.onBack).toHaveBeenCalledTimes(2);
  });

  it("ignores repeats, typing in a field and Ctrl/Alt/Meta shortcuts", () => {
    const h = handlers();
    renderHook(() => useStageKeys(h));
    press("ArrowRight", { repeat: true });
    press("ArrowRight", { ctrlKey: true });
    press("PageDown", { metaKey: true });
    const { getByRole } = render(<input aria-label="field" />);
    fireEvent.keyDown(getByRole("textbox"), { key: " " });
    expect(h.onNext).not.toHaveBeenCalled();
  });

  it("lets Enter on a focused button click it instead of advancing twice", () => {
    const h = handlers();
    renderHook(() => useStageKeys(h));
    const { getByRole } = render(<button type="button">Back</button>);
    fireEvent.keyDown(getByRole("button"), { key: "Enter" });
    expect(h.onNext).not.toHaveBeenCalled();
  });

  it("resets only on R pressed twice within three seconds, saying it is armed", () => {
    const h = handlers();
    const { result } = renderHook(() => useStageKeys(h));
    act(() => {
      press("r", { code: "KeyR" });
    });
    expect(result.current).toBe("r");
    expect(h.onReset).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(3100);
    });
    expect(result.current).toBeNull();
    act(() => {
      press("r", { code: "KeyR" });
    });
    act(() => {
      // An Arabic layout types "ق" on the R key; the key's position counts.
      press("ق", { code: "KeyR" });
    });
    expect(h.onReset).toHaveBeenCalledTimes(1);
    expect(result.current).toBeNull();
  });

  it("approves on A A only where approving is allowed", () => {
    const off = handlers();
    const { unmount } = renderHook(() => useStageKeys(off));
    press("a", { code: "KeyA" });
    press("a", { code: "KeyA" });
    expect(off.onApprove).not.toHaveBeenCalled();
    unmount();

    const on = handlers({ approveEnabled: true });
    const { result } = renderHook(() => useStageKeys(on));
    act(() => {
      press("a", { code: "KeyA" });
    });
    expect(result.current).toBe("a");
    act(() => {
      press("a", { code: "KeyA" });
    });
    expect(on.onApprove).toHaveBeenCalledTimes(1);
  });

  it("jumps with Shift and a digit, and leaves Shift+D to the presenter bar", () => {
    const h = handlers();
    renderHook(() => useStageKeys(h));
    press("^", { code: "Digit6", shiftKey: true });
    expect(h.onJump).toHaveBeenCalledWith(6);
    press("D", { code: "KeyD", shiftKey: true });
    press("ArrowRight", { shiftKey: true });
    expect(h.onNext).not.toHaveBeenCalled();
    expect(h.onBlank).not.toHaveBeenCalled();
  });

  it("picks operator sizes with 1 to 3 on the scale frame only", () => {
    const off = handlers();
    const { unmount } = renderHook(() => useStageKeys(off));
    press("2", { code: "Digit2" });
    expect(off.onSize).not.toHaveBeenCalled();
    unmount();
    const on = handlers({ sizesEnabled: true });
    renderHook(() => useStageKeys(on));
    press("2", { code: "Digit2" });
    press("4", { code: "Digit4" });
    expect(on.onSize).toHaveBeenCalledTimes(1);
    expect(on.onSize).toHaveBeenCalledWith(1);
  });

  it("blanks on . or B, and any key brings the artboard back without acting", () => {
    const h = handlers();
    const { rerender } = renderHook((p: StageKeyHandlers) => useStageKeys(p), {
      initialProps: h,
    });
    press(".");
    press("b", { code: "KeyB" });
    expect(h.onBlank).toHaveBeenNthCalledWith(1, true);
    expect(h.onBlank).toHaveBeenNthCalledWith(2, true);
    const blanked = handlers({ blank: true });
    rerender(blanked);
    press("ArrowRight");
    expect(blanked.onBlank).toHaveBeenCalledWith(false);
    expect(blanked.onNext).not.toHaveBeenCalled();
    press("Shift");
    expect(blanked.onBlank).toHaveBeenCalledTimes(1);
  });

  it("toggles fullscreen on F", () => {
    const h = handlers();
    renderHook(() => useStageKeys(h));
    press("f", { code: "KeyF" });
    expect(h.onFullscreen).toHaveBeenCalledTimes(1);
  });

  it("toggles auto-play on P, and any other key takes back control before doing its job", () => {
    const h = handlers({ autoPlay: true });
    renderHook(() => useStageKeys(h));
    press("p", { code: "KeyP" });
    expect(h.onAutoPlay).toHaveBeenCalledOnce();
    expect(h.onTakeBack).not.toHaveBeenCalled();
    press("PageDown");
    expect(h.onTakeBack).toHaveBeenCalledOnce();
    expect(h.onNext).toHaveBeenCalledOnce();
    press("x", { code: "KeyX" });
    expect(h.onTakeBack).toHaveBeenCalledTimes(2);
  });

  it("doesn't take back control when auto-play is off, or on the presenter bar's Shift+D", () => {
    const off = handlers();
    renderHook(() => useStageKeys(off));
    press("PageDown");
    expect(off.onTakeBack).not.toHaveBeenCalled();
    const on = handlers({ autoPlay: true });
    renderHook(() => useStageKeys(on));
    press("D", { code: "KeyD", shiftKey: true });
    press("Shift");
    expect(on.onTakeBack).not.toHaveBeenCalled();
  });
});
