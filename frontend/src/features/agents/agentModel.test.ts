import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { fetchAgentModel, useAgentModel } from "./agentModel";

const BASE = "http://api.test";
const answer = (body: unknown, status = 200) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status }));

describe("fetchAgentModel", () => {
  it("names the model the backend's agents call", async () => {
    const fetch = answer({ status: "ok", model: "openai/gpt-oss-120b" });
    expect(await fetchAgentModel({ baseUrl: `${BASE}/`, fetch })).toBe(
      "openai/gpt-oss-120b",
    );
    expect(fetch).toHaveBeenCalledWith(`${BASE}/api/health`, expect.anything());
  });

  it("says there is no model when the backend runs without a key", async () => {
    const fetch = answer({ status: "ok", model: null });
    expect(await fetchAgentModel({ baseUrl: BASE, fetch })).toBeNull();
  });

  it("says there is no model without a backend: the local engine is rule-based and scripted", async () => {
    const fetch = answer({ status: "ok", model: "x" });
    expect(await fetchAgentModel({ baseUrl: undefined, fetch })).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("doesn't know when the backend fails or answers something else", async () => {
    expect(
      await fetchAgentModel({ baseUrl: BASE, fetch: answer({}, 500) }),
    ).toBeUndefined();
    expect(
      await fetchAgentModel({ baseUrl: BASE, fetch: answer({ model: 3 }) }),
    ).toBeUndefined();
    const down = vi.fn(async () => {
      throw new TypeError("offline");
    });
    expect(await fetchAgentModel({ baseUrl: BASE, fetch: down })).toBe(
      undefined,
    );
  });
});

describe("useAgentModel", () => {
  it("is unknown until the backend answers, then names its model", async () => {
    const fetcher = vi.fn(async () => "openai/gpt-oss-120b");
    const { result } = renderHook(() => useAgentModel(fetcher));
    expect(result.current).toBeUndefined();
    await waitFor(() => expect(result.current).toBe("openai/gpt-oss-120b"));
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("knows at once there is no model without a backend", () => {
    const { result } = renderHook(() => useAgentModel(null));
    expect(result.current).toBeNull();
  });
});
