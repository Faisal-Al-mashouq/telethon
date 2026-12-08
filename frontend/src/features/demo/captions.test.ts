import { describe, expect, it } from "vitest";
import { messages } from "@/i18n/messages";
import { translate } from "@/i18n/translate";
import type { Locale } from "@/data/types";
import { stageCaption, type Translate } from "./captions";
import { stagedRelay, STAGED_RELAY } from "./stagedRelay";
import { STAGED_SENTINEL, stagedSentinel } from "./stagedSentinel";

const tFor =
  (locale: Locale): Translate =>
  (key, vars) =>
    translate(messages[locale].demo, locale, key as never, vars);

const sentinel = stagedSentinel(
  { injectedAt: 0, approvedAt: 1000 },
  1000 + STAGED_SENTINEL.fixMs,
);
const relay = stagedRelay(
  { preparedAt: 0, spawnedAt: 20_000, approvedAt: 30_000 },
  30_000 + STAGED_RELAY.fixMs,
);
const numbers = (locale: Locale, sizeIndex = 2) =>
  Array.from(
    { length: 9 },
    (_, step) =>
      stageCaption(tFor(locale), { step, sizeIndex, sentinel, relay, locale })
        .number,
  );

describe("stageCaption", () => {
  it("gives every frame its tangible number, from the same view the frame shows", () => {
    expect(numbers("en")).toEqual([
      "12,000 pilot lines · 14.2 events/s",
      "312 customers · 18.0% vs 2.0%",
      "312 > 200",
      "312 · 0 calls · 0 tickets · 309 fixed",
      "0 order numbers asked",
      "7 checks · 92% · Nova 0 of 23",
      "A A · 1 approval → 21 customers",
      "Fixed in 17 s · 21 told",
      "SAR 15.6M cut a year · 2.4×",
    ]);
  });

  it("fills the captions that carry numbers", () => {
    const t = tFor("en");
    const at = (step: number) =>
      stageCaption(t, { step, sizeIndex: 0, sentinel, relay, locale: "en" })
        .caption;
    expect(at(2)).toBe(
      "312 is over our 200 cap and runs on Nova's systems, so a person approves.",
    );
    expect(at(3)).toBe(
      "A fix counts only when the download completes. 309 verified, 3 go to a person.",
    );
  });

  it("follows the chosen operator size on the last frame", () => {
    expect(numbers("en", 0)[8]).toBe("SAR 340k cut a year · 1.4×");
  });

  it("says where the case went before the partner has fixed it", () => {
    const sent = stagedRelay(
      { preparedAt: 0, spawnedAt: 20_000, approvedAt: 30_000 },
      31_000,
    );
    expect(
      stageCaption(tFor("en"), {
        step: 7,
        sizeIndex: 0,
        sentinel,
        relay: sent,
        locale: "en",
      }).number,
    ).toBe("Sent to Nova Mobile · 0 told");
  });

  it("reads in Arabic", () => {
    const ar = numbers("ar");
    expect(ar[5]).toBe("7 فحوصات · 92٪ · نوفا 0 من 23");
    expect(ar[6]).toBe("A A · موافقة واحدة ← 21 عميلًا");
    expect(ar[7]).toBe("أُصلحت خلال 17 ث · وصل التحديث إلى 21");
  });
});
