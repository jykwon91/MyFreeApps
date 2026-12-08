/** A quest id from the address: plain digits for a whole number above zero ("007" reads as 7), else null (not a quest). */
export function parseQuestId(raw: string | undefined): number | null {
  if (!raw || !/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}
