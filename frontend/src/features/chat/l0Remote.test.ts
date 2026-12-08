import { describe, expect, it, vi } from "vitest";
import { modelAvailable, parseTurn, remoteL0Turn, usesModel } from "./l0Remote";

const BASE = "http://api.test/";

function answering(status: number, body: unknown) {
  return vi.fn(
    async () =>
      new Response(status === 204 ? null : JSON.stringify(body), { status }),
  );
}

describe("modelAvailable", () => {
  it("needs a backend", () => {
    vi.stubEnv("NEXT_PUBLIC_CASERELAY_API_URL", "");
    expect(modelAvailable()).toBe(false);
    vi.stubEnv("NEXT_PUBLIC_CASERELAY_API_URL", "http://api.test");
    expect(modelAvailable()).toBe(true);
    vi.unstubAllEnvs();
  });
});

describe("usesModel", () => {
  it("is on only where L0 talks freely", () => {
    expect(usesModel("describe")).toBe(true);
    expect(usesModel("escalated")).toBe(true);
    expect(usesModel("phone")).toBe(false);
    expect(usesModel("code")).toBe(false);
    expect(usesModel("order")).toBe(false);
  });
});

describe("parseTurn", () => {
  it("takes a reply, and a move to the phone step", () => {
    const body = {
      messages: [{ from: "l0", text: "Your number?", widget: "phone" }],
      step: "phone",
    };
    expect(parseTurn(body)).toEqual(body);
  });

  it.each([
    ["nothing", null],
    ["no messages", { messages: [] }],
    ["a customer message", { messages: [{ from: "customer", text: "hi" }] }],
    ["an empty reply", { messages: [{ from: "l0", text: " " }] }],
    [
      "a widget the model can't open",
      { messages: [{ from: "l0", text: "hi", widget: "orders" }] },
    ],
    [
      "a step the model can't take",
      { messages: [{ from: "l0", text: "hi" }], step: "escalated" },
    ],
  ])("refuses %s", (_, body) => {
    expect(parseTurn(body)).toBeNull();
  });
});

describe("remoteL0Turn", () => {
  it("asks the backend in the chat's language", async () => {
    const fetch = answering(200, { messages: [{ from: "l0", text: "Hi" }] });

    const turn = await remoteL0Turn("ar", { baseUrl: BASE, fetch });

    expect(turn).toEqual({ messages: [{ from: "l0", text: "Hi" }] });
    expect(fetch).toHaveBeenCalledWith(
      "http://api.test/api/customer/l0/reply",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ locale: "ar" }),
      }),
    );
  });

  it("asks the server to hold its answer for the chat's typing pause", async () => {
    const fetch = answering(200, { messages: [{ from: "l0", text: "Hi" }] });

    await remoteL0Turn("en", { baseUrl: BASE, fetch, delayMs: 1440 });

    expect(fetch).toHaveBeenCalledWith(
      "http://api.test/api/customer/l0/reply",
      expect.objectContaining({
        body: JSON.stringify({ locale: "en", delayMs: 1440 }),
      }),
    );
  });

  it("falls back without a backend", async () => {
    const fetch = vi.fn();
    expect(await remoteL0Turn("en", { baseUrl: undefined, fetch })).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([204, 502, 503])("falls back on HTTP %i", async (status) => {
    const fetch = answering(status, { detail: "no" });
    expect(await remoteL0Turn("en", { baseUrl: BASE, fetch })).toBeNull();
  });

  it("falls back when the backend is unreachable", async () => {
    const fetch = vi.fn(async () => {
      throw new TypeError("offline");
    });
    expect(await remoteL0Turn("en", { baseUrl: BASE, fetch })).toBeNull();
  });
});
