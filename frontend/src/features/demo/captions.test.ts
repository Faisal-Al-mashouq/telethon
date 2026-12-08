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

const captions = (locale: Locale) =>
  Array.from(
    { length: 9 },
    (_, step) =>
      stageCaption(tFor(locale), {
        step,
        sizeIndex: 2,
        sentinel,
        relay,
        locale,
      }).caption,
  );
/** Words a reader has to take in: anything with a letter or a digit. */
const words = (text: string) =>
  text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

describe("stageCaption", () => {
  it("gives every frame one tangible number, from the same view the frame shows", () => {
    expect(numbers("en")).toEqual([
      "12,000 pilot lines watched",
      "312 customers affected",
      "312 > 200",
      "309 fixed before anyone called",
      "0 order numbers asked",
      "92% sure it's Nova Mobile",
      "1 approval → 21 customers",
      "Hand-off to fix: 17 s",
      "SAR 15.6M cut a year · 2.4×",
    ]);
  });

  it("keeps every caption to eight words or fewer, in English and Arabic", () => {
    for (const locale of ["en", "ar"] as const)
      for (const caption of captions(locale)) {
        expect(words(caption), caption).toBeLessThanOrEqual(8);
        expect(caption).not.toMatch(/\{\w+\}/);
      }
    expect(captions("en")).toEqual([
      "Sentinel watches every event before anyone calls.",
      "One phone group fails after Nova's change.",
      "Over our 200 cap, so a person approves.",
      "Counted fixed only once the download completes.",
      "Another fault, no alarm: Hana writes first.",
      "L1 runs seven checks, each with evidence.",
      "One approval tells every customer in the group.",
      "Nova's agent fixes it; Hana is told.",
      "At your scale, from our money model.",
    ]);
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
    ).toBe("Sent to Nova Mobile");
  });

  it("reads in Arabic", () => {
    const ar = numbers("ar");
    expect(ar[1]).toBe("312 عميلًا متأثرًا");
    expect(ar[3]).toBe("309 أُصلحت قبل أي اتصال");
    expect(ar[5]).toBe("ثقة 92٪: الخلل لدى نوفا موبايل");
    expect(ar[6]).toBe("موافقة واحدة ← 21 عميلًا");
    expect(ar[7]).toBe("من الإحالة إلى الإصلاح: 17 ث");
    expect(ar[8]).toMatch(/2\.4×/);
  });
});
