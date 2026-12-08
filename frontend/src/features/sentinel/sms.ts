// How many SMS parts a message takes, so the preview can say "2 SMS parts" honestly.

// GSM 03.38 basic alphabet (the escape-table characters count as two septets).
const GSM_BASIC =
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
const GSM_EXTENDED = "^{}\[~]|€\f";

/** Direction marks the screen adds around Latin runs; they aren't sent. */
const BIDI_CONTROLS = /[⁦-⁩‎‏]/g;

export interface SmsSize {
  encoding: "GSM-7" | "UCS-2";
  /** Characters as the network counts them (septets for GSM-7, code units for UCS-2). */
  length: number;
  parts: number;
}

/**
 * GSM-7 fits 160 characters in one part and 153 per part once split; anything outside the GSM
 * alphabet (Arabic, "•") makes the whole message UCS-2: 70 in one part, 67 per part once split.
 */
export function smsSize(text: string): SmsSize {
  const body = text.replace(BIDI_CONTROLS, "");
  let septets = 0;
  let gsm = true;
  for (const ch of body) {
    if (GSM_BASIC.includes(ch)) septets += 1;
    else if (GSM_EXTENDED.includes(ch)) septets += 2;
    else {
      gsm = false;
      break;
    }
  }
  if (gsm) {
    return {
      encoding: "GSM-7",
      length: septets,
      parts: septets <= 160 ? 1 : Math.ceil(septets / 153),
    };
  }
  const length = body.length; // UTF-16 code units, as UCS-2 counts them
  return {
    encoding: "UCS-2",
    length,
    parts: length <= 70 ? 1 : Math.ceil(length / 67),
  };
}
