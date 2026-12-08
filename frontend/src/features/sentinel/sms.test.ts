import { describe, expect, it } from "vitest";
import { smsSize } from "./sms";

describe("smsSize", () => {
  it("fits 160 GSM characters in one part and splits at 153", () => {
    expect(smsSize("a".repeat(160))).toEqual({
      encoding: "GSM-7",
      length: 160,
      parts: 1,
    });
    expect(smsSize("a".repeat(161)).parts).toBe(2);
    expect(smsSize("a".repeat(306)).parts).toBe(2);
    expect(smsSize("a".repeat(307)).parts).toBe(3);
  });

  it("counts escape-table characters as two", () => {
    expect(smsSize("€").length).toBe(2);
  });

  it("switches to UCS-2 for Arabic: 70 in one part, 67 per part once split", () => {
    expect(smsSize("ا".repeat(70))).toEqual({
      encoding: "UCS-2",
      length: 70,
      parts: 1,
    });
    expect(smsSize("ا".repeat(71)).parts).toBe(2);
    expect(smsSize("ا".repeat(134)).parts).toBe(2);
    expect(smsSize("ا".repeat(135)).parts).toBe(3);
  });

  it("ignores the direction marks the screen adds", () => {
    expect(smsSize("⁦••31⁩").length).toBe(4);
  });

  it("sizes the eSIM fixed message the way the preview header says", () => {
    const ar =
      "عميلنا العزيز، تعذّر تنزيل الشريحة الإلكترونية للرقم المنتهي بـ ⁦••31⁩، وقد أعدنا إرسالها وتم تثبيتها. لا يلزمك أي إجراء. نوفا موبايل";
    expect(smsSize(ar)).toMatchObject({ encoding: "UCS-2", parts: 2 });
  });
});
