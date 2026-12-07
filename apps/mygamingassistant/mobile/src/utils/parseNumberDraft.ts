import type { NumberDraft } from "../types/NumberDraft";

const THOUSANDS_GROUPING = /^\d{1,3}(,\d{3})+$/;
const LONE_SEPARATOR = /^[.,]$/;

/**
 * The text as a number in [min, max] with at most `decimals` places (a comma counts as the point, as some keyboards type it;
 * "1,000" is refused as a grouping, not read as 1). A lone point or comma is an entry not yet finished. Whole numbers by default.
 */
export function parseNumberDraft(text: string, min: number, max: number, decimals = 0): NumberDraft {
  const typed = text.trim();
  if (typed === "") return { kind: "empty" };
  if (decimals > 0 && LONE_SEPARATOR.test(typed)) return { kind: "unfinished" };
  if (THOUSANDS_GROUPING.test(typed)) return { kind: "invalid", reason: "grouping" };
  const trimmed = typed.replace(",", ".");
  const shape = decimals === 0 ? /^\d+$/ : new RegExp(`^(\\d+(\\.\\d{0,${decimals}})?|\\.\\d{1,${decimals}})$`);
  if (!shape.test(trimmed)) return { kind: "invalid", reason: "shape" };
  const value = Number(trimmed);
  return value >= min && value <= max ? { kind: "valid", value } : { kind: "invalid", reason: "range" };
}
