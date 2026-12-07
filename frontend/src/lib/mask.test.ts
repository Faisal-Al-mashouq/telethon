import { describe, expect, it } from "vitest";
import { formatPhone, maskFreeText, maskName, maskPhone } from "./mask";

describe("maskName", () => {
  it("keeps the first letter and the last-name initial", () => {
    expect(maskName("Hana Yousef")).toBe("H••• Y.");
  });

  it("works for Arabic names", () => {
    expect(maskName("هناء يوسف")).toBe("ه••• ي.");
  });

  it("handles a single name", () => {
    expect(maskName("Faisal")).toBe("F•••");
  });

  it("returns an empty string for an empty name", () => {
    expect(maskName("  ")).toBe("");
  });
});

describe("maskPhone", () => {
  it("keeps the country code, the first digit and the last two", () => {
    expect(maskPhone("+966552147731")).toBe("+966 5• ••• ••31");
  });
});

describe("formatPhone", () => {
  it("groups a Saudi mobile number", () => {
    expect(formatPhone("+966552147731")).toBe("+966 55 214 7731");
  });
});

describe("maskFreeText", () => {
  it("masks emails, phone numbers and long reference numbers in free text", () => {
    const out = maskFreeText(
      "Email me at hana.yousef@gmail.com or call 0552147731, ref TXN-88412093.",
    );
    expect(out).not.toMatch(/hana\.yousef|gmail|0552147731|88412093/);
    expect(out).toMatch(/h•••@•••/);
    expect(out).toMatch(/•+31/);
    expect(out).toMatch(/TXN-•+93/);
  });

  it("masks Arabic-Indic digit runs too", () => {
    expect(maskFreeText("رقمي ٠٥٥٢١٤٧٧٣١")).not.toMatch(/٠٥٥٢١٤٧/);
  });

  it("masks numbers split by dots or brackets, and Persian digits", () => {
    const out = maskFreeText(
      "call 055.214.7731 or (055) 214 7731, or ۰۵۵۲۱۴۷۷۳۱",
    );
    expect(out).not.toMatch(/214|۰۵۵۲۱۴/);
    expect(out).toMatch(/•+31/);
  });

  it("masks the customer's own name where they say it", () => {
    const out = maskFreeText("Hi, my name is Hana Yousef. اسمي هناء يوسف", [
      "Hana Yousef",
      "هناء يوسف",
    ]);
    expect(out).not.toMatch(/Hana|Yousef|هناء|يوسف/);
    expect(out).toMatch(/H••• Y•••/);
    expect(maskFreeText("Ali paid", ["Al Hana"])).toBe("Ali paid");
  });

  it("leaves prices, plan sizes and short references alone", () => {
    const text = "I paid 115 riyals for the 10 GB plan, order ORD-77812.";
    expect(maskFreeText(text)).toBe(text);
  });
});
