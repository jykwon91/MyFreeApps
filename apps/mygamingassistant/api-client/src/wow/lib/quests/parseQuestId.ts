/** A quest id from the address: a whole number above zero, else null (not a quest). */
export function parseQuestId(raw: string | undefined): number | null {
  if (!raw) return null;
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}
