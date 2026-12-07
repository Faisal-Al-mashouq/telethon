import { afterEach, describe, expect, it } from "vitest";
import { DemoApiError } from "@/data/api";
import { apiErrorKind, apiErrorMessage, documentLocale } from "./apiError";

const failed = (status: number) => new DemoApiError("raw detail", status);

describe("apiErrorKind", () => {
  it.each([
    [0, "network"],
    [401, "forbidden"],
    [403, "forbidden"],
    [404, "notFound"],
    [409, "conflict"],
    [400, "invalid"],
    [422, "invalid"],
    [500, "server"],
    [502, "server"],
    [429, "server"],
  ] as const)("maps status %i to %s", (status, kind) => {
    expect(apiErrorKind(failed(status))).toBe(kind);
  });

  it("tells a request that timed out apart from one that never got through", () => {
    expect(apiErrorKind(new DemoApiError("slow", 0, true))).toBe("timeout");
    expect(apiErrorKind(new DemoApiError("down", 0, false))).toBe("network");
  });

  it("tells a full demo apart from an ordinary conflict, since only a reset helps", () => {
    expect(
      apiErrorKind(new DemoApiError("full", 409, false, "demo_full")),
    ).toBe("full");
    expect(apiErrorKind(new DemoApiError("taken", 409, false, "other"))).toBe(
      "conflict",
    );
  });

  it("treats anything that isn't a backend reply as a server problem", () => {
    expect(apiErrorKind(new Error("boom"))).toBe("server");
    expect(apiErrorKind("boom")).toBe("server");
  });
});

describe("apiErrorMessage", () => {
  it("says what happened and what to do, in English", () => {
    expect(apiErrorMessage(failed(0), "en")).toBe(
      "Can't reach the server. Check your connection and try again.",
    );
    expect(apiErrorMessage(failed(404), "en")).toBe(
      "This item no longer exists. Refresh to see the latest.",
    );
    expect(apiErrorMessage(failed(409), "en")).toBe(
      "Someone already changed this. Check the latest and try again.",
    );
  });

  it("warns that a timed-out change may still go through, so a retry could repeat it", () => {
    const timedOut = new DemoApiError("raw detail", 0, true);
    expect(apiErrorMessage(timedOut, "en")).toBe(
      "The server is slow to respond. Your change may still go through, so check before trying again.",
    );
    expect(apiErrorMessage(timedOut, "ar")).toBe(
      "الخادم بطيء في الاستجابة. قد يُنفَّذ تغييرك رغم ذلك، فتحقّق قبل المحاولة مرة أخرى.",
    );
  });

  it("asks for a reset when the demo is full, in both languages", () => {
    const full = new DemoApiError("raw detail", 409, false, "demo_full");
    expect(apiErrorMessage(full, "en")).toBe(
      "The demo is full. Reset it to keep going.",
    );
    expect(apiErrorMessage(full, "ar")).toBe(
      "العرض التجريبي ممتلئ. أعد ضبطه للمتابعة.",
    );
  });

  it("speaks Arabic in Arabic", () => {
    expect(apiErrorMessage(failed(500), "ar")).toBe(
      "حدث خطأ في الخادم. حاول مرة أخرى بعد قليل.",
    );
  });

  it("never shows the server's own wording", () => {
    for (const status of [0, 401, 404, 409, 422, 500])
      for (const locale of ["en", "ar"] as const)
        expect(apiErrorMessage(failed(status), locale)).not.toContain(
          "raw detail",
        );
  });
});

describe("documentLocale", () => {
  afterEach(() => {
    document.documentElement.lang = "";
  });

  it("is the page's language", () => {
    document.documentElement.lang = "ar";
    expect(documentLocale()).toBe("ar");
  });

  it("falls back to English for anything else", () => {
    document.documentElement.lang = "fr";
    expect(documentLocale()).toBe("en");
  });
});
