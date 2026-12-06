import { describe, expect, it } from "vitest";
import { translate } from "./translate";

const dict = {
  greeting: "Hello {name}",
  nested: { title: "Queue" },
  customers: { one: "{count} customer", other: "{count} customers" },
};
const ar = {
  greeting: "مرحبًا {name}",
  nested: { title: "الطابور" },
  customers: {
    zero: "لا عملاء",
    one: "عميل واحد",
    two: "عميلان",
    few: "{count} عملاء",
    many: "{count} عميلًا",
    other: "{count} عميل",
  },
};

describe("translate", () => {
  it("reads nested keys and fills variables", () => {
    expect(translate(dict, "en", "greeting", { name: "Layla" })).toBe(
      "Hello Layla",
    );
    expect(translate(dict, "en", "nested.title")).toBe("Queue");
  });

  it("picks the English plural form from count", () => {
    expect(translate(dict, "en", "customers", { count: 1 })).toBe("1 customer");
    expect(translate(dict, "en", "customers", { count: 21 })).toBe(
      "21 customers",
    );
  });

  it("picks Arabic plural forms, including dual and few", () => {
    expect(translate(ar, "ar", "customers", { count: 2 })).toBe("عميلان");
    expect(translate(ar, "ar", "customers", { count: 3 })).toBe("3 عملاء");
    expect(translate(ar, "ar", "customers", { count: 21 })).toBe("21 عميلًا");
  });

  it("shows the key instead of crashing when a message is missing", () => {
    expect(translate(dict, "en", "nope.missing")).toBe("nope.missing");
  });
});
