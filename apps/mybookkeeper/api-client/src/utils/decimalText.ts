import type { DecimalSeparator } from "@platform/core/types/text/decimal-separator";

const SPACES = /[\s\u00a0\u202f]/g;
const DIGITS = /^\d+$/;
const GROUP_SIZE = 3;
const UNREADABLE = { problem: "unreadable" } as const;
const GROUPED = /^[1-9]\d{0,2}(?:,\d{3})+$/;

/** A comma keypad's lone "." followed by exactly three digits, with no decimal mark typed. */
function isAmbiguousDecimal(decimalSeparator: DecimalSeparator, fraction: string | undefined, groups: string[]): boolean {
  if (decimalSeparator !== "," || fraction !== undefined || groups.length !== 2) return false;
  const [whole, group] = groups;
  return DIGITS.test(whole) && DIGITS.test(group) && group.length === GROUP_SIZE;
}

/** What a typed number reads as: its canonical text, or why it can't be read ("ambiguous" when it could be thousands or decimals). */
export type DecimalReading = { text: string } | { problem: "unreadable" | "ambiguous" };

/**
 * A typed share count or price as the canonical "1234.5678" the server reads:
 * "" when blank, a problem when it can't be read for sure. Unlike money, any
 * number of decimals is kept (the caller limits them). The keypad's own
 * separator starts the decimals; the other mark may group thousands in threes.
 * On a comma keypad a lone "." with exactly three digits after it ("1.234",
 * "0.125") is German thousands or a decimal pasted from a dot locale, so it is
 * ambiguous and refused rather than guessed (read as 1234 it would be saved a
 * thousand times too big); "1.234.567" and "1.234,5" are unambiguous. On a dot
 * keypad "1,000" is ordinary thousands grouping, but a group starting with 0
 * ("0,125") can't be one: it is a decimal typed on the wrong keypad, so it is
 * unreadable. A leading "$" is dropped; a minus sign is unreadable.
 */
export function readDecimalText(text: string, decimalSeparator: DecimalSeparator): DecimalReading {
  const body = text.replace(SPACES, "").replace(/^\$/, "");
  if (body === "") return { text: "" };
  const grouping = decimalSeparator === "." ? "," : ".";
  const parts = body.split(decimalSeparator);
  if (parts.length > 2) return UNREADABLE;
  const [rawWhole, fraction] = parts;
  const groups = rawWhole.split(grouping);
  if (isAmbiguousDecimal(decimalSeparator, fraction, groups)) return { problem: "ambiguous" };
  const whole = groups.join(",");
  let digits: string;
  if (whole === "") digits = "";
  else if (DIGITS.test(whole)) digits = whole;
  else if (GROUPED.test(whole)) digits = whole.replace(/,/g, "");
  else return UNREADABLE;
  if (fraction !== undefined && !DIGITS.test(fraction)) return UNREADABLE;
  if (digits === "" && fraction === undefined) return UNREADABLE;
  const normalized = digits.replace(/^0+(?=\d)/, "") || "0";
  return { text: fraction === undefined ? normalized : `${normalized}.${fraction}` };
}

/** The canonical text of a typed number: "" when blank, undefined when it can't be read for sure. */
export function decimalText(text: string, decimalSeparator: DecimalSeparator): string | undefined {
  const reading = readDecimalText(text, decimalSeparator);
  return "text" in reading ? reading.text : undefined;
}

/** Digits after the point in a canonical decimal string. */
export function decimalPlaces(canonical: string): number {
  const point = canonical.indexOf(".");
  return point < 0 ? 0 : canonical.length - point - 1;
}
