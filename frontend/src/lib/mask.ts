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
// Seven or more digits, Western or Arabic-Indic, optionally split by spaces or dashes: phones,
// card and account numbers, transaction references. Prices and plan sizes are shorter.
const LONG_NUMBER = /[\d\u0660-\u0669](?:[\s-]?[\d\u0660-\u0669]){6,}/g;

/** Masks personal data inside the customer's own words; keeps the last two digits to match on. */
export function maskFreeText(text: string): string {
  return text
    .replace(EMAIL, `$1${DOT.repeat(3)}@${DOT.repeat(3)}`)
    .replace(LONG_NUMBER, (run) => {
      const digits = Array.from(run.replace(/[\s-]/g, ""));
      return DOT.repeat(digits.length - 2) + digits.slice(-2).join("");
    });
}
