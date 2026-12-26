import type { DecimalSeparator } from "@platform/core/types/text/decimal-separator";

const SPACES = /[\s\u00a0\u202f]/g;
const DIGITS = /^\d+$/;
const GROUP_SIZE = 3;
const GROUPED = /^[1-9]\d{0,2}(?:,\d{3})+$/;

/** A comma keypad's lone "." followed by exactly three digits, with no decimal mark typed. */
function isAmbiguousDecimal(decimalSeparator: DecimalSeparator, fraction: string | undefined, groups: string[]): boolean {
  return decimalSeparator === "," && fraction === undefined && groups.length === 2 && groups[1].length === GROUP_SIZE;
}

/**
 * A typed share count or price as the canonical "1234.5678" the server reads:
 * "" when blank, undefined when it can't be read for sure. Unlike money, any
 * number of decimals is kept (the caller limits them). The keypad's own
 * separator starts the decimals; the other mark may group thousands in threes.
 * On a comma keypad a lone "." with exactly three digits after it ("1.234",
 * "0.125") is German thousands or a decimal pasted from a dot locale, so it is
 * refused rather than guessed (read as 1234 it would be saved a thousand times
 * too big); "1.234.567" and "1.234,5" are unambiguous. On a dot keypad "1,000"
 * is ordinary thousands grouping, but a group starting with 0 ("0,125") can't
 * be one: it is a decimal typed on the wrong keypad, so it is refused. A
 * leading "$" is dropped; a minus sign is unreadable.
 */
export function decimalText(text: string, decimalSeparator: DecimalSeparator): string | undefined {
  const body = text.replace(SPACES, "").replace(/^\$/, "");
  if (body === "") return "";
  const grouping = decimalSeparator === "." ? "," : ".";
  const parts = body.split(decimalSeparator);
  if (parts.length > 2) return undefined;
  const [rawWhole, fraction] = parts;
  const groups = rawWhole.split(grouping);
  if (isAmbiguousDecimal(decimalSeparator, fraction, groups)) return undefined;
  const whole = groups.join(",");
  let digits: string;
  if (whole === "") digits = "";
  else if (DIGITS.test(whole)) digits = whole;
  else if (GROUPED.test(whole)) digits = whole.replace(/,/g, "");
  else return undefined;
  if (fraction !== undefined && !DIGITS.test(fraction)) return undefined;
  if (digits === "" && fraction === undefined) return undefined;
  const normalized = digits.replace(/^0+(?=\d)/, "") || "0";
  return fraction === undefined ? normalized : `${normalized}.${fraction}`;
}

/** Digits after the point in a canonical decimal string. */
export function decimalPlaces(canonical: string): number {
  const point = canonical.indexOf(".");
  return point < 0 ? 0 : canonical.length - point - 1;
}
