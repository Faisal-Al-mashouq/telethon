import { describe, expect, it } from "vitest";
import { messages, type Namespace } from "./messages";
import type { MessageTree } from "./translate";

function keys(tree: MessageTree, prefix = ""): string[] {
  return Object.entries(tree).flatMap(([k, v]) => {
    if (typeof v === "string" || typeof v.other === "string")
      return [`${prefix}${k}`];
    return keys(v, `${prefix}${k}.`);
  });
}

describe.each(Object.keys(messages.en) as Namespace[])("%s messages", (ns) => {
  it("has the same keys in Arabic and English", () => {
    expect(keys(messages.ar[ns]).sort()).toEqual(keys(messages.en[ns]).sort());
  });

  it("has no empty strings", () => {
    const empty = (tree: MessageTree): boolean =>
      Object.values(tree).some((v) =>
        typeof v === "string" ? v.trim() === "" : empty(v),
      );
    expect(empty(messages.en[ns])).toBe(false);
    expect(empty(messages.ar[ns])).toBe(false);
  });
});

describe("demo stage messages", () => {
  it("are registered in both languages, with every Arabic plural form a count can pick", () => {
    expect(messages.en.demo).toBeDefined();
    expect(messages.ar.demo).toBeDefined();
    const forms = new Intl.PluralRules("ar").resolvedOptions().pluralCategories;
    const plurals = (tree: MessageTree): MessageTree[] =>
      Object.values(tree).flatMap((v) =>
        typeof v === "string"
          ? []
          : typeof v.other === "string"
            ? [v]
            : plurals(v),
      );
    const arabic = plurals(messages.ar.demo);
    expect(arabic.length).toBeGreaterThan(0);
    for (const p of arabic)
      expect(Object.keys(p).sort()).toEqual([...forms].sort());
  });
});
