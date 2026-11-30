/** Adds `situation` to the picked ones, or takes it out if it's already there. */
export function toggleTaxSituation(selected: readonly string[], situation: string): string[] {
  return selected.includes(situation) ? selected.filter((value) => value !== situation) : [...selected, situation];
}
