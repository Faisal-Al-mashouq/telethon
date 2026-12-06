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
