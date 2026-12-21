import { MAX_HIT_PCT } from "../../data/compare/compareConfig";

/** What typed text means for "hit % from your other gear": a percentage, null when emptied, undefined (leave it) for anything else. */
export function hitPctFromText(text: string): number | null | undefined {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  const n = Number(trimmed);
  if (Number.isFinite(n) && n >= 0 && n <= MAX_HIT_PCT) return n;
  return undefined;
}
