// Nova, Rawabi and Sahab are operators (MVNOs). Soob is the one in the middle. The code still
// calls them "aggregator" (ids, routes, the owner enum), but no person or model should read it.
import { describe, expect, it } from "vitest";
import { agents } from "@/data/agents";
import { buildContent } from "@/data/contentExport";
import { messages, type Namespace } from "./messages";

const FORBIDDEN = /aggregator|مجم[ً-ْ]*ع/i;

/** The owner enum value. It is an id, never shown as it is. */
const ENUM_VALUES = new Set(["aggregator"]);

/** ICU placeholder names and select cases are code: `{aggregator}`, `aggregator {…}`. */
function withoutIcuNames(text: string): string {
  return text
    .replace(/\{\s*aggregator\b/g, "{")
    .replace(/\baggregator\s*\{/g, "{");
}

function strings(value: unknown, path = ""): [string, string][] {
  if (typeof value === "string") return [[path, value]];
  if (Array.isArray(value))
    return value.flatMap((v, i) => strings(v, `${path}[${i}]`));
  if (value && typeof value === "object")
    return Object.entries(value).flatMap(([k, v]) =>
      strings(v, path ? `${path}.${k}` : k),
    );
  return [];
}

function offenders(value: unknown, clean = (s: string) => s): string[] {
  return strings(value)
    .filter(([, s]) => !ENUM_VALUES.has(s) && FORBIDDEN.test(clean(s)))
    .map(([path, s]) => `${path}: ${s}`);
}

describe("the word 'aggregator' stays out of what people and models read", () => {
  describe.each(["en", "ar"] as const)("%s messages", (locale) => {
    it.each(Object.keys(messages[locale]) as Namespace[])("%s", (ns) => {
      expect(offenders(messages[locale][ns], withoutIcuNames)).toEqual([]);
    });
  });

  it("in the demo content exported to the backend", () => {
    expect(offenders(buildContent())).toEqual([]);
  });

  it("in the agents' knowledge and tool catalogue", () => {
    expect(offenders(agents)).toEqual([]);
  });
});
