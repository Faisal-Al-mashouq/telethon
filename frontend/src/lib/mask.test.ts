import { describe, expect, it } from "vitest";
import { formatPhone, maskName, maskPhone } from "./mask";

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
