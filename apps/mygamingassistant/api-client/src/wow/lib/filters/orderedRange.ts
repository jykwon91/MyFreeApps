/** A range typed backwards (30 to 20) read low to high; an end left empty stays open. */
export function orderedRange(from: number | null, to: number | null): { low: number | null; high: number | null } {
  if (from !== null && to !== null && from > to) return { low: to, high: from };
  return { low: from, high: to };
}
