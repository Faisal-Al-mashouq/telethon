const DOT = "•";

/** "Hana Yousef" -> "H••• Y.". Staff views show this until someone reveals the name. */
export function maskName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";
  const first = `${Array.from(parts[0])[0]}${DOT.repeat(3)}`;
  if (parts.length === 1) return first;
  const last = Array.from(parts[parts.length - 1])[0];
  return `${first} ${last}.`;
}

function splitSaudi(phone: string) {
  const digits = phone.replace(/[^\d]/g, "");
  const national = digits.startsWith("966") ? digits.slice(3) : digits;
  return { country: "+966", national };
}

/** "+966552147731" -> "+966 5• ••• ••31". */
export function maskPhone(phone: string): string {
  const { country, national } = splitSaudi(phone);
  const tail = national.slice(-2);
  return `${country} ${national[0]}${DOT} ${DOT.repeat(3)} ${DOT.repeat(2)}${tail}`;
}

/** "+966552147731" -> "+966 55 214 7731". */
export function formatPhone(phone: string): string {
  const { country, national } = splitSaudi(phone);
  return `${country} ${national.slice(0, 2)} ${national.slice(2, 5)} ${national.slice(5)}`;
}

const EMAIL = /([^\s@])[^\s@]*@[^\s@]+\.[A-Za-z]{2,}/g;
// Seven or more digits (Western, Arabic-Indic or Persian), optionally split by spaces, dots,
// dashes or brackets: phones, card and account numbers, transaction references. Prices and plan
// sizes are shorter.
const DIGIT = "[\\d\\u0660-\\u0669\\u06F0-\\u06F9]";
const LONG_NUMBER = new RegExp(`${DIGIT}(?:[\\s.()-]{0,2}${DIGIT}){6,}`, "g");
const SEPARATORS = /[\s.()-]/g;

const escape = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Masks personal data inside the customer's own words: emails, long numbers (keeping the last two
 * digits to match on) and any word of the customer's own `names`.
 */
export function maskFreeText(text: string, names: string[] = []): string {
  const words = names
    .flatMap((n) => n.split(/\s+/))
    .filter((w) => w.length > 1);
  let out = text;
  for (const word of words)
    out = out.replace(
      new RegExp(`(?<!\\p{L})${escape(word)}(?!\\p{L})`, "giu"),
      (hit) => Array.from(hit)[0] + DOT.repeat(3),
    );
  return out
    .replace(EMAIL, `$1${DOT.repeat(3)}@${DOT.repeat(3)}`)
    .replace(LONG_NUMBER, (run) => {
      const digits = Array.from(run.replace(SEPARATORS, ""));
      return DOT.repeat(digits.length - 2) + digits.slice(-2).join("");
    });
}
