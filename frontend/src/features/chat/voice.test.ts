import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  callScript,
  startCall,
  type CallHandlers,
  type TranscriptLine,
} from "./voice";

const pace = { connectMs: 100, wordMs: 10, gapMs: 50 };

function handlers() {
  const lines = new Map<string, TranscriptLine>();
  const h = {
    onConnected: vi.fn(),
    onLine: vi.fn((l: TranscriptLine) => lines.set(l.id, l)),
    onSpeaking: vi.fn(),
    onEnd: vi.fn(),
  } satisfies CallHandlers;
  return { h, lines };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("callScript", () => {
  it("has customer and assistant turns in both languages", () => {
    for (const locale of ["en", "ar"] as const) {
      const script = callScript({ locale, mode: "report", orderLabel: "X" });
      expect(script[0].speaker).toBe("l0");
      expect(script.some((l) => l.speaker === "customer")).toBe(true);
      expect(script.some((l) => l.text.includes("X"))).toBe(true);
    }
  });

  it("reads the live status when the customer already has a case", () => {
    const script = callScript({
      locale: "en",
      mode: "status",
      status: "Your provider is fixing it.",
    });
    expect(
      script.some((l) => l.text.includes("Your provider is fixing it.")),
    ).toBe(true);
  });
});

describe("startCall", () => {
  it("connects, streams every line word by word, then ends on its own", () => {
    const { h, lines } = handlers();
    startCall(
      { locale: "en", mode: "report", orderLabel: "5G unlimited eSIM" },
      h,
      pace,
    );
    expect(h.onConnected).not.toHaveBeenCalled();
    vi.advanceTimersByTime(100);
    expect(h.onConnected).toHaveBeenCalled();
    expect(h.onSpeaking).toHaveBeenLastCalledWith("l0");

    vi.advanceTimersByTime(60_000);
    const script = callScript({
      locale: "en",
      mode: "report",
      orderLabel: "5G unlimited eSIM",
    });
    expect([...lines.values()].map((l) => l.text)).toEqual(
      script.map((l) => l.text),
    );
    expect([...lines.values()].every((l) => l.final)).toBe(true);
    // Partial lines came first: the transcript streams.
    expect(h.onLine.mock.calls.length).toBeGreaterThan(script.length);
    expect(h.onSpeaking).toHaveBeenLastCalledWith(null);
    expect(h.onEnd).toHaveBeenCalledWith({
      completed: true,
      statement: script.find((l) => l.speaker === "customer")!.text,
    });
  });

  it("stops when the caller hangs up", () => {
    const { h } = handlers();
    const call = startCall(
      { locale: "ar", mode: "report", orderLabel: "x" },
      h,
      pace,
    );
    vi.advanceTimersByTime(150);
    call.hangUp();
    const seen = h.onLine.mock.calls.length;
    vi.advanceTimersByTime(60_000);
    expect(h.onLine.mock.calls.length).toBe(seen);
    expect(h.onEnd).toHaveBeenCalledTimes(1);
    expect(h.onEnd).toHaveBeenCalledWith(
      expect.objectContaining({ completed: false }),
    );
  });

  it("waits for the customer while they are muted", () => {
    const { h, lines } = handlers();
    const call = startCall(
      { locale: "en", mode: "report", orderLabel: "x" },
      h,
      pace,
    );
    call.setMuted(true);
    vi.advanceTimersByTime(60_000);
    expect([...lines.values()].every((l) => l.speaker === "l0")).toBe(true);
    expect(h.onEnd).not.toHaveBeenCalled();
    call.setMuted(false);
    vi.advanceTimersByTime(60_000);
    expect(h.onEnd).toHaveBeenCalledWith(
      expect.objectContaining({ completed: true }),
    );
  });
});
