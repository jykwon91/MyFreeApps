import type { NumberDraft } from "../types/NumberDraft";

const THOUSANDS_GROUPING = /^\d{1,3}(,\d{3})+$/;

/** The text as a number in [min, max] with at most `decimals` places (a comma counts as the point, as some keyboards type it; "1,000" is refused, not read as 1). Whole numbers by default. */
export function parseNumberDraft(text: string, min: number, max: number, decimals = 0): NumberDraft {
  const typed = text.trim();
  if (typed === "") return { kind: "empty" };
  if (THOUSANDS_GROUPING.test(typed)) return { kind: "invalid" };
  const trimmed = typed.replace(",", ".");
  const shape = decimals === 0 ? /^\d+$/ : new RegExp(`^(\\d+(\\.\\d{0,${decimals}})?|\\.\\d{1,${decimals}})$`);
  const value = shape.test(trimmed) ? Number(trimmed) : Number.NaN;
  return value >= min && value <= max ? { kind: "valid", value } : { kind: "invalid" };
}
